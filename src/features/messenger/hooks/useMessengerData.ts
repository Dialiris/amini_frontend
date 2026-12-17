
import { processIncomingMessage } from '../api/process-incoming-message'
import { useCallback, useEffect, useRef, useState } from 'react'

import { getCurrentSession } from '../../auth/model/session'
import { updateMessageStatus } from '../api/message-storage'
import type { MessageStatus } from '../types/message'

import { getChats } from '../api/get-chats'
import { getChatDetails } from '../api/get-chat-details'
import { getUsers } from '../api/get-users'
import { processPendingSyncEvents } from '../services/sync-event-processor'

import type { Chat } from '../types/chat'
import type { MessengerUser } from '../types/user'
import type {
  OnlineListPayload,
  PresencePayload,
} from '../../../services/websocket/websocket-types'
import type { StoredSyncEvent } from '../../../services/storage/sync-events'

interface MessengerData {
  chats: Chat[]
  users: MessengerUser[]
  isLoadingChats: boolean
  isLoadingUsers: boolean
  chatsError: string
  usersError: string
  searchUsers: (query: string) => Promise<void>
}

interface SyncReadyPayload {
  userId: string
  deviceId: string
}

interface UnreadUpdatePayload {
  chat_id: string
  count: number
}

function parseUnreadUpdate(
  payload: unknown,
): UnreadUpdatePayload | null {
  if (
    typeof payload !== 'object' ||
    payload === null ||
    !('chat_id' in payload) ||
    !('count' in payload) ||
    typeof payload.chat_id !== 'string' ||
    !Number.isSafeInteger(payload.count) ||
    (payload.count as number) < 0
  ) {
    return null
  }

  return {
    chat_id: payload.chat_id,
    count: payload.count as number,
  }
}

function parseStatusUpdate(payload: unknown): {
  message_id: string
  chat_id: string
  status: MessageStatus
} | null {
  if (!payload || typeof payload !== 'object') return null

  const value = payload as Record<string, unknown>

  if (
    typeof value.message_id !== 'string' ||
    typeof value.chat_id !== 'string' ||
    (value.status !== 'delivered' && value.status !== 'read')
  ) {
    return null
  }

  return {
    message_id: value.message_id,
    chat_id: value.chat_id,
    status: value.status,
  }
}

async function applyStatusUpdate(payload: unknown): Promise<void> {
  const update = parseStatusUpdate(payload)

  if (!update) {
    throw new Error('Некорректное событие status_update')
  }

  const session = getCurrentSession()

  if (!session?.user?.id || !session.deviceId) {
    return
  }

  await updateMessageStatus(
    session.user.id,
    session.deviceId,
    update.message_id,
    update.status,
  )

  window.dispatchEvent(
    new CustomEvent('amini:message-stored', {
      detail: {
        userId: session.user.id,
        deviceId: session.deviceId,
        chatId: update.chat_id,
      },
    }),
  )
}

/**
 * Добавляет к личным чатам username второго участника.
 *
 * GET /chats не возвращает участников, поэтому сначала
 * получаем детали каждого личного чата, а затем сопоставляем
 * user_id собеседников с пользователями из GET /users.
 */
async function enrichChatsWithPeerNames(
  chats: Chat[],
  currentUserId: string,
): Promise<Chat[]> {
  const directChats = chats.filter(
    (chat) => chat.type === 'direct',
  )

  if (directChats.length === 0) {
    return chats
  }

  const detailsResults = await Promise.allSettled(
    directChats.map((chat) => getChatDetails(chat.id)),
  )

  const peerIdsByChatId = new Map<string, string>()
  const peerIds = new Set<string>()

  for (let index = 0; index < directChats.length; index += 1) {
    const result = detailsResults[index]

    if (result.status !== 'fulfilled') {
      console.error(
        `Не удалось получить участников чата ${directChats[index].id}:`,
        result.reason,
      )
      continue
    }

    const peer = result.value.members.find(
      (member) => member.user_id !== currentUserId,
    )

    if (!peer) {
      continue
    }

    peerIdsByChatId.set(directChats[index].id, peer.user_id)
    peerIds.add(peer.user_id)
  }

  if (peerIds.size === 0) {
    return chats
  }

  const usernames = new Map<string, string>()
  let cursor: string | undefined

  try {
    do {
      const response = await getUsers({
        limit: 50,
        cursor,
      })

      for (const user of response.items) {
        if (peerIds.has(user.id)) {
          usernames.set(user.id, user.username)
        }
      }

      cursor = response.next_cursor || undefined

      if (usernames.size === peerIds.size) {
        break
      }
    } while (cursor)
  } catch (error) {
    console.error(
      'Не удалось загрузить имена собеседников:',
      error,
    )

    return chats
  }

  return chats.map((chat) => {
    if (chat.type !== 'direct') {
      return chat
    }

    const peerId = peerIdsByChatId.get(chat.id)
    const username = peerId
      ? usernames.get(peerId)
      : undefined

    return username
      ? { ...chat, peer_username: username }
      : chat
  })
}

export function useMessengerData(): MessengerData {
  const [chats, setChatsState] = useState<Chat[]>([])
  const [users, setUsers] = useState<MessengerUser[]>([])
  const [isLoadingChats, setIsLoadingChats] = useState(true)
  const [isLoadingUsers, setIsLoadingUsers] = useState(true)
  const [chatsError, setChatsError] = useState('')
  const [usersError, setUsersError] = useState('')

  const searchRequestId = useRef(0)
  const onlineUserIds = useRef<Set<string>>(new Set())
  const chatsRef = useRef<Chat[]>([])

  const setChats = useCallback((nextChats: Chat[]) => {
    chatsRef.current = nextChats
    setChatsState(nextChats)
  }, [])

  const searchUsers = useCallback(async (query: string) => {
    const requestId = ++searchRequestId.current

    setIsLoadingUsers(true)
    setUsersError('')

    try {
      const response = await getUsers({
        q: query.trim() || undefined,
        limit: 50,
      })

      if (requestId !== searchRequestId.current) return

      setUsers(
        response.items.map((user) => ({
          ...user,
          online: onlineUserIds.current.has(user.id),
        })),
      )
    } catch (requestError) {
      if (requestId !== searchRequestId.current) return

      setUsersError(
        requestError instanceof Error
          ? requestError.message
          : 'Не удалось загрузить пользователей',
      )
    } finally {
      if (requestId === searchRequestId.current) {
        setIsLoadingUsers(false)
      }
    }
  }, [])

  useEffect(() => {
    let isActive = true

    async function loadChats() {
      try {
        const response = await getChats()
        const currentUserId = getCurrentSession()?.user?.id

        const enrichedChats = currentUserId
          ? await enrichChatsWithPeerNames(
              response.items,
              currentUserId,
            )
          : response.items

        if (isActive) {
          setChats(enrichedChats)
          setChatsError('')
        }
      } catch (requestError) {
        if (isActive) {
          setChatsError(
            requestError instanceof Error
              ? requestError.message
              : 'Не удалось загрузить чаты',
          )
        }
      } finally {
        if (isActive) {
          setIsLoadingChats(false)
        }
      }
    }

    function applyUnreadUpdate(payload: unknown): void {
      const update = parseUnreadUpdate(payload)

      if (!update) {
        throw new Error('Некорректное событие unread_update')
      }

      const updatedChats = chatsRef.current.map((chat) =>
        chat.id === update.chat_id
          ? { ...chat, unread_count: update.count }
          : chat,
      )

      setChats(updatedChats)
    }

    async function applyGroupUpdated(): Promise<void> {
      const response = await getChats()
      const currentUserId = getCurrentSession()?.user?.id

      const enrichedChats = currentUserId
        ? await enrichChatsWithPeerNames(
            response.items,
            currentUserId,
          )
        : response.items

      if (isActive) {
        setChats(enrichedChats)
      }
    }

    /**
     * Обрабатывает входящее сообщение.
     *
     * Если сообщение относится к ещё неизвестному чату,
     * запрашивает обновление списка чатов.
     */
    async function applyIncomingMessage(payload: unknown): Promise<void> {
      await processIncomingMessage(payload)

      if (
        !payload ||
        typeof payload !== 'object' ||
        !('chat_id' in payload) ||
        typeof payload.chat_id !== 'string'
      ) {
        return
      }

      const chatId = payload.chat_id

      const chatAlreadyExists = chatsRef.current.some(
        (chat) => chat.id === chatId,
      )

      if (!chatAlreadyExists) {
        window.dispatchEvent(
          new CustomEvent('amini:chats-updated'),
        )
      }
    }

    const syncHandlers = {
      unread_update: async (event: StoredSyncEvent) => {
        applyUnreadUpdate(event.payload)
      },
      group_updated: async () => {
        await applyGroupUpdated()
      },
      message: async (event: StoredSyncEvent) => {
        await applyIncomingMessage(event.payload)
      },
      message_sync: async (event: StoredSyncEvent) => {
        await applyIncomingMessage(event.payload)
      },
      status_update: async (event: StoredSyncEvent) => {
        await applyStatusUpdate(event.payload)
      },
    }

    function handleOnlineList(event: Event) {
      const customEvent = event as CustomEvent<OnlineListPayload>
      const onlineIds = new Set(customEvent.detail.user_ids)

      onlineUserIds.current = onlineIds

      setUsers((currentUsers) =>
        currentUsers.map((user) => ({
          ...user,
          online: onlineIds.has(user.id),
        })),
      )
    }

    function handleChatsUpdated() {
      void getChats()
        .then(async (response) => {
          const currentUserId = getCurrentSession()?.user?.id

          const enrichedChats = currentUserId
            ? await enrichChatsWithPeerNames(
                response.items,
                currentUserId,
              )
            : response.items

          if (isActive) {
            setChats(enrichedChats)
            setChatsError('')
          }
        })
        .catch((requestError) => {
          if (isActive) {
            setChatsError(
              requestError instanceof Error
                ? requestError.message
                : 'Не удалось обновить список чатов',
            )
          }
        })
    }

    function handlePresence(event: Event) {
      const customEvent = event as CustomEvent<PresencePayload>
      const { user_id, online } = customEvent.detail

      if (online) {
        onlineUserIds.current.add(user_id)
      } else {
        onlineUserIds.current.delete(user_id)
      }

      setUsers((currentUsers) =>
        currentUsers.map((user) =>
          user.id === user_id
            ? { ...user, online }
            : user,
        ),
      )
    }

    function handleWebSocketEvent(event: Event) {
      const customEvent = event as CustomEvent<{
        type: string
        payload?: unknown
      }>

      if (customEvent.detail.type === 'unread_update') {
        try {
          applyUnreadUpdate(customEvent.detail.payload)
        } catch (error) {
          console.error('Ошибка обработки unread_update:', error)
        }
      }

      if (customEvent.detail.type === 'group_updated') {
        void applyGroupUpdated().catch((error) => {
          console.error(
            'Не удалось обновить чаты после изменения группы:',
            error,
          )
        })
      }

      if (customEvent.detail.type === 'status_update') {
        void applyStatusUpdate(customEvent.detail.payload).catch((error) => {
          console.error('Ошибка обработки status_update:', error)
        })
      }

      if (
        customEvent.detail.type === 'message' ||
        customEvent.detail.type === 'message_sync'
      ) {
        void applyIncomingMessage(customEvent.detail.payload).catch((error) => {
          console.error('Ошибка обработки входящего сообщения:', error)
        })
      }
    }

    function handleSyncReady(event: Event) {
      const customEvent = event as CustomEvent<SyncReadyPayload>
      const { userId, deviceId } = customEvent.detail

      if (
        typeof userId !== 'string' ||
        typeof deviceId !== 'string' ||
        !userId ||
        !deviceId
      ) {
        return
      }

      void processPendingSyncEvents({
        userId,
        deviceId,
        handlers: syncHandlers,
      }).catch((error) => {
        console.error('Ошибка обработки очереди синхронизации:', error)
      })
    }

    window.addEventListener('amini:online-list', handleOnlineList)
    window.addEventListener('amini:presence', handlePresence)
    window.addEventListener('amini:websocket-event', handleWebSocketEvent)
    window.addEventListener('amini:sync-ready', handleSyncReady)
    window.addEventListener('amini:chats-updated', handleChatsUpdated)

    void loadChats()
    void Promise.resolve().then(() => searchUsers(''))

    return () => {
      isActive = false
      searchRequestId.current += 1

      window.removeEventListener('amini:online-list', handleOnlineList)
      window.removeEventListener('amini:presence', handlePresence)
      window.removeEventListener('amini:websocket-event', handleWebSocketEvent)
      window.removeEventListener('amini:sync-ready', handleSyncReady)
      window.removeEventListener('amini:chats-updated', handleChatsUpdated)
    }
  }, [searchUsers, setChats])

  return {
    chats,
    users,
    isLoadingChats,
    isLoadingUsers,
    chatsError,
    usersError,
    searchUsers,
  }
}
