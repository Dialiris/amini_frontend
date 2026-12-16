
import { useCallback, useEffect, useRef, useState } from 'react'

import { getCurrentSession } from '../../auth/model/session'
import { getMessages } from '../api/message-storage'
import { loadChatHistoryPage } from '../api/load-chat-history'
import type { StoredMessage } from '../api/message-storage'

interface UseChatMessagesResult {
  messages: StoredMessage[]
  isLoading: boolean
  isLoadingOlder: boolean
  hasMore: boolean
  error: string
  reload: () => Promise<void>
  loadOlder: () => Promise<void>
}

export function useChatMessages(
  chatId: string | null,
): UseChatMessagesResult {
  const [messages, setMessages] = useState<StoredMessage[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [isLoadingOlder, setIsLoadingOlder] = useState(false)
  const [hasMore, setHasMore] = useState(false)
  const [error, setError] = useState('')

  const requestId = useRef(0)
  const nextCursor = useRef('')
  const olderRequestInProgress = useRef(false)

  const session = getCurrentSession()
  const userId = session?.user?.id ?? null
  const deviceId = session?.deviceId ?? null

  const reload = useCallback(async () => {
    const currentRequestId = ++requestId.current

    nextCursor.current = ''
    olderRequestInProgress.current = false
    setHasMore(false)
    setIsLoadingOlder(false)

    if (!chatId || !userId || !deviceId) {
      setMessages([])
      setIsLoading(false)
      setError('')
      return
    }

    setIsLoading(true)
    setError('')

    try {
      const cachedMessages = await getMessages(
        userId,
        deviceId,
        chatId,
      )

      if (currentRequestId !== requestId.current) return

      setMessages(cachedMessages)

      const result = await loadChatHistoryPage({
        chatId,
        limit: 50,
      })

      if (currentRequestId !== requestId.current) return

      nextCursor.current = result.nextCursor
      setHasMore(result.hasMore)

      const updatedMessages = await getMessages(
        userId,
        deviceId,
        chatId,
      )

      if (currentRequestId === requestId.current) {
        setMessages(updatedMessages)
      }
    } catch (loadError) {
      if (currentRequestId === requestId.current) {
        setError(
          loadError instanceof Error
            ? loadError.message
            : 'Не удалось загрузить историю сообщений',
        )
      }
    } finally {
      if (currentRequestId === requestId.current) {
        setIsLoading(false)
      }
    }
  }, [chatId, userId, deviceId])

  const loadOlder = useCallback(async () => {
    if (
      !chatId ||
      !userId ||
      !deviceId ||
      !nextCursor.current ||
      olderRequestInProgress.current
    ) {
      return
    }

    const currentRequestId = requestId.current
    const cursor = nextCursor.current

    olderRequestInProgress.current = true
    setIsLoadingOlder(true)
    setError('')

    try {
      const result = await loadChatHistoryPage({
        chatId,
        before: cursor,
        limit: 50,
      })

      if (currentRequestId !== requestId.current) return

      nextCursor.current = result.nextCursor
      setHasMore(result.hasMore)

      const updatedMessages = await getMessages(
        userId,
        deviceId,
        chatId,
      )

      if (currentRequestId === requestId.current) {
        setMessages(updatedMessages)
      }
    } catch (loadError) {
      if (currentRequestId === requestId.current) {
        setError(
          loadError instanceof Error
            ? loadError.message
            : 'Не удалось загрузить предыдущие сообщения',
        )
      }
    } finally {
      olderRequestInProgress.current = false

      if (currentRequestId === requestId.current) {
        setIsLoadingOlder(false)
      }
    }
  }, [chatId, userId, deviceId])

  useEffect(() => {
    const initialLoad = Promise.resolve().then(() => reload())
    void initialLoad

    function handleMessageStored(event: Event) {
      const customEvent = event as CustomEvent<{
        userId: string
        deviceId: string
        chatId: string
      }>

      const detail = customEvent.detail

      if (
        detail?.userId === userId &&
        detail?.deviceId === deviceId &&
        detail?.chatId === chatId
      ) {
        void getMessages(userId!, deviceId!, chatId!).then(
          setMessages,
        )
      }
    }

    window.addEventListener(
      'amini:message-stored',
      handleMessageStored,
    )

    return () => {
      requestId.current += 1

      window.removeEventListener(
        'amini:message-stored',
        handleMessageStored,
      )
    }
  }, [reload, chatId, userId, deviceId])

  return {
    messages,
    isLoading,
    isLoadingOlder,
    hasMore,
    error,
    reload,
    loadOlder,
  }
}
