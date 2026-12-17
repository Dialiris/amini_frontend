import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react'

import { getCurrentSession } from '../../auth/model/session'
import { getChatDetails } from '../api/get-chat-details'
import { getUsers } from '../api/get-users'
import { sendMessage } from '../api/send-message'
import { sendFile } from '../api/send-file'
import { downloadAndDecryptFile } from '../api/download-decrypted-file'
import { getActiveWebSocketClient } from '../../../services/websocket/websocket-instance'
import { useChatMessages } from '../hooks/useChatMessages'

import type { Chat } from '../types/chat'
import type { MessengerUser } from '../types/user'
import type { MessageRecord } from '../types/message'

import './ChatWindow.css'

interface ChatWindowProps {
  chat: Chat
  recipientUserId: string | null
  peerUser: MessengerUser | null
  onOpenChatInfo: () => void
  onOpenMessageSearch: () => void
  selectedMessageId: string | null
  onBack: () => void
}

interface SelectedMention {
  id: string
  username: string
}

interface MentionContext {
  start: number
  end: number
  query: string
}

function getMentionContext(
  value: string,
  cursor: number,
): MentionContext | null {
  const beforeCursor = value.slice(0, cursor)
  const match = beforeCursor.match(/(^|\s)@([^\s@]*)$/)

  if (!match) return null

  return {
    start: cursor - match[0].length + match[1].length,
    end: cursor,
    query: match[2],
  }
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function formatFileSize(size: number): string {
  if (size < 1024) {
    return `${size} Б`
  }

  if (size < 1024 * 1024) {
    return `${(size / 1024).toFixed(1)} КБ`
  }

  return `${(size / (1024 * 1024)).toFixed(1)} МБ`
}

function ChatWindow({
  chat,
  recipientUserId,
  peerUser,
  onOpenChatInfo,
  onOpenMessageSearch,
  selectedMessageId,
  onBack,
}: ChatWindowProps) {
  const [pendingRecipientUserId, setPendingRecipientUserId] =
    useState(recipientUserId)

  // У ещё не созданного чата нет истории на сервере.
  // Передаём null, чтобы useChatMessages не запрашивал её.
  const {
    messages,
    isLoading,
    isLoadingOlder,
    hasMore,
    error,
    loadOlder,
  } = useChatMessages(
    pendingRecipientUserId ? null : chat.id,
  )

  const [text, setText] = useState('')
  const [isSending, setIsSending] = useState(false)
  const [sendError, setSendError] = useState('')
  const [isDownloadingFileId, setIsDownloadingFileId] =
    useState<string | null>(null)
  const [lastReadSeq, setLastReadSeq] = useState<number | null>(null)
  const [readPositionChatId, setReadPositionChatId] =
    useState<string | null>(null)

  const isReadPositionLoaded = readPositionChatId === chat.id

  const [mentionMembersState, setMentionMembersState] = useState<{
    chatId: string
    users: MessengerUser[]
  } | null>(null)

  const mentionMembers =
    chat.type === 'group' &&
    !pendingRecipientUserId &&
    mentionMembersState?.chatId === chat.id
      ? mentionMembersState.users
      : []

  const [selectedMentions, setSelectedMentions] =
    useState<SelectedMention[]>([])
  const [mentionContext, setMentionContext] =
    useState<MentionContext | null>(null)

  const messagesContainerRef = useRef<HTMLDivElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const formRef = useRef<HTMLFormElement>(null)

  const lastReadSeqRef = useRef<number | null>(null)
  const visibleMessageSeqs = useRef(new Set<number>())
  const readInProgress = useRef(false)

// Граница последнего прочитанного сообщения.
// Первое непрочитанное ищем среди входящих сообщений после этой границы.
  const initialUnreadAfterSeqRef = useRef<number | null>(null)
  const initialScrollDoneRef = useRef(false)
  const wasAtBottomRef = useRef(true)
  const previousMessageCountRef = useRef(0)

  const currentUserId = getCurrentSession()?.user?.id

  const memberUsernames = Object.fromEntries(
    mentionMembers.map((member) => [member.id, member.username]),
  )

  // Сбрасываем состояние прокрутки при переключении чата.
  useEffect(() => {
    initialUnreadAfterSeqRef.current = null
    initialScrollDoneRef.current = false
    wasAtBottomRef.current = true
    previousMessageCountRef.current = 0

    lastReadSeqRef.current = null
    visibleMessageSeqs.current.clear()
    readInProgress.current = false
  }, [chat.id])

  // Загружаем участников группы для упоминаний.
  useEffect(() => {
    if (chat.type !== 'group' || pendingRecipientUserId) {
      return
    }

    let active = true

    async function loadMentionMembers() {
      try {
        const details = await getChatDetails(chat.id)
        const activeMemberIds = new Set(
          details.members
            .map((member) => member.user_id)
            .filter((id) => id !== currentUserId),
        )

        const usernames: MessengerUser[] = []
        let cursor: string | undefined

        do {
          const response = await getUsers({
            limit: 50,
            cursor,
          })

          usernames.push(
            ...response.items.filter((user) =>
              activeMemberIds.has(user.id),
            ),
          )

          cursor = response.next_cursor || undefined
        } while (cursor)

        if (active) {
          setMentionMembersState({
            chatId: chat.id,
            users: usernames,
          })
        }
      } catch (loadError) {
        console.error(
          'Не удалось загрузить участников для упоминаний:',
          loadError,
        )
      }
    }

    void loadMentionMembers()

    return () => {
      active = false
    }
  }, [chat.id, chat.type, currentUserId, pendingRecipientUserId])

  // Получаем позицию последнего прочитанного сообщения.
  useEffect(() => {
    let active = true

    async function loadReadPosition() {
      if (pendingRecipientUserId) {
        initialUnreadAfterSeqRef.current = null
        lastReadSeqRef.current = null
        setLastReadSeq(null)
        setReadPositionChatId(chat.id)
        return
      }

      if (!currentUserId) {
        setReadPositionChatId(chat.id)
        return
      }

      try {
        const details = await getChatDetails(chat.id)

        if (!active) return

        const member = details.members.find(
          (item) => item.user_id === currentUserId,
        )

        if (!member) {
          throw new Error(
            'Текущий пользователь не найден среди участников чата',
          )
        }

        const lastReadSeq = Math.max(
          member.last_read_seq,
          member.visible_from_seq - 1,
        )

        lastReadSeqRef.current = lastReadSeq
        setLastReadSeq(lastReadSeq)

        initialUnreadAfterSeqRef.current =
          chat.unread_count > 0 ? lastReadSeq : null
      } catch (loadError) {
        console.error(
          'Не удалось загрузить позицию прочтения:',
          loadError,
        )

        initialUnreadAfterSeqRef.current = null
      } finally {
        if (active) {
          setReadPositionChatId(chat.id)
        }
      }
    }

    void loadReadPosition()

    return () => {
      active = false
    }
  }, [
    chat.id,
    chat.unread_count,
    currentUserId,
    pendingRecipientUserId,
  ])

  // Догружаем историю, пока не дойдём до границы прочтения.
  useEffect(() => {
    if (
      pendingRecipientUserId ||
      isLoading ||
      isLoadingOlder ||
      !isReadPositionLoaded ||
      initialScrollDoneRef.current
    ) {
      return
    }

    const lastReadSeq = initialUnreadAfterSeqRef.current

    if (
      lastReadSeq !== null &&
      messages.length > 0 &&
      messages[0].seq > lastReadSeq &&
      hasMore
    ) {
      void loadOlder()
    }
  }, [
    pendingRecipientUserId,
    isLoading,
    isLoadingOlder,
    isReadPositionLoaded,
    messages,
    hasMore,
    loadOlder,
  ])

  // Начальная позиция: первое входящее непрочитанное сообщение
  // либо конец чата, если непрочитанных нет.
  useEffect(() => {
    if (
      pendingRecipientUserId ||
      isLoading ||
      isLoadingOlder ||
      !isReadPositionLoaded ||
      initialScrollDoneRef.current
    ) {
      return
    }

    const lastReadSeq = initialUnreadAfterSeqRef.current

    // Ещё не дошли до границы прочтения — ждём предыдущую страницу.
    if (
      lastReadSeq !== null &&
      messages.length > 0 &&
      messages[0].seq > lastReadSeq &&
      hasMore
    ) {
      return
    }

    const container = messagesContainerRef.current

    if (!container) return

    let targetMessage: (typeof messages)[number] | undefined

    if (lastReadSeq !== null) {
      // Ищем именно первое входящее сообщение после прочитанной границы.
      targetMessage = messages.find(
        (message) =>
          message.seq > lastReadSeq &&
          message.sender_id !== currentUserId,
      )
    }

    if (targetMessage) {
      const target = container.querySelector<HTMLElement>(
        `[data-message-id="${CSS.escape(targetMessage.id)}"]`,
      )

      if (target) {
        target.scrollIntoView({
          behavior: 'auto',
          block: 'start',
        })
      } else {
        container.scrollTop = container.scrollHeight
      }
    } else {
      container.scrollTop = container.scrollHeight
    }

    initialScrollDoneRef.current = true
    previousMessageCountRef.current = messages.length

    const distanceToBottom =
      container.scrollHeight -
      container.scrollTop -
      container.clientHeight

    wasAtBottomRef.current = distanceToBottom <= 80
  }, [
    pendingRecipientUserId,
    isLoading,
    isLoadingOlder,
    isReadPositionLoaded,
    messages,
    hasMore,
    currentUserId,
  ])

  // При появлении новых сообщений прокручиваем вниз только тогда,
  // когда пользователь до этого уже находился внизу.
  useEffect(() => {
    if (!initialScrollDoneRef.current) return

    const container = messagesContainerRef.current

    if (!container) return

    const hasNewMessages =
      messages.length > previousMessageCountRef.current

    if (hasNewMessages && wasAtBottomRef.current) {
      container.scrollTop = container.scrollHeight
    }

    previousMessageCountRef.current = messages.length
  }, [messages])

  // Переход к сообщению, выбранному в локальном поиске.
  useEffect(() => {
    if (!selectedMessageId || isLoading) return

    const container = messagesContainerRef.current

    if (!container) return

    const target = container.querySelector<HTMLElement>(
      `[data-message-id="${CSS.escape(selectedMessageId)}"]`,
    )

    target?.scrollIntoView({
      behavior: 'smooth',
      block: 'center',
    })
  }, [selectedMessageId, messages, isLoading])

  const advanceReadBoundary = useCallback(() => {
    if (
      !currentUserId ||
      lastReadSeqRef.current === null ||
      readInProgress.current
    ) {
      return
    }

    let nextSeq = lastReadSeqRef.current
    let lastMessage: (typeof messages)[number] | null = null
    let hasIncomingMessage = false

    const orderedMessages = [...messages].sort(
      (a, b) => a.seq - b.seq,
    )

    for (const message of orderedMessages) {
      if (message.seq <= nextSeq) continue

      const isOwn = message.sender_id === currentUserId

      if (
        !isOwn &&
        !visibleMessageSeqs.current.has(message.seq)
      ) {
        break
      }

      nextSeq = message.seq
      lastMessage = message

      if (!isOwn) {
        hasIncomingMessage = true
      }
    }

    if (!lastMessage || !hasIncomingMessage) return

    readInProgress.current = true

    try {
      const client = getActiveWebSocketClient()

      if (!client.isAuthenticated()) return

      client.send({
        type: 'read',
        id: crypto.randomUUID(),
        payload: {
          chat_id: chat.id,
          up_to_message_id: lastMessage.id,
        },
      })

      lastReadSeqRef.current = nextSeq
      setLastReadSeq(nextSeq)
    } catch (readError) {
      console.error(
        'Не удалось отправить отметку прочтения:',
        readError,
      )
    } finally {
      readInProgress.current = false
    }
  }, [chat.id, currentUserId, messages])

  // Отслеживаем видимость входящих сообщений для отметки прочтения.
  useEffect(() => {
    const container = messagesContainerRef.current

    if (!container || lastReadSeq === null) return

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue

          const element = entry.target as HTMLElement
          const seq = Number(element.dataset.seq)

          if (Number.isSafeInteger(seq)) {
            visibleMessageSeqs.current.add(seq)
          }
        }

        advanceReadBoundary()
      },
      {
        root: container,
        threshold: 0.6,
      },
    )

    container
      .querySelectorAll<HTMLElement>(
        '.chat-window__message--incoming[data-seq]',
      )
      .forEach((element) => observer.observe(element))

    return () => observer.disconnect()
  }, [messages, lastReadSeq, advanceReadBoundary])

  function handleTextChange(
    event: React.ChangeEvent<HTMLTextAreaElement>,
  ) {
    const value = event.target.value
    setText(value)

    const context = getMentionContext(
      value,
      event.target.selectionStart,
    )

    setMentionContext(context)

    setSelectedMentions((current) =>
      current.filter((mention) =>
        value.includes(`@${mention.username}`),
      ),
    )
  }

  function handleTextKeyDown(
    event: React.KeyboardEvent<HTMLTextAreaElement>,
  ) {
    if (
      event.key !== 'Enter' ||
      event.shiftKey ||
      event.nativeEvent.isComposing
    ) {
      return
    }

    event.preventDefault()

    if (!isSending && text.trim()) {
      formRef.current?.requestSubmit()
    }
  }

  function handleSelectMention(member: MessengerUser) {
    if (!mentionContext) return

    const nextText =
      text.slice(0, mentionContext.start) +
      `@${member.username} ` +
      text.slice(mentionContext.end)

    setText(nextText)

    setSelectedMentions((current) => {
      if (current.some((mention) => mention.id === member.id)) {
        return current
      }

      return [
        ...current,
        {
          id: member.id,
          username: member.username,
        },
      ]
    })

    setMentionContext(null)
  }

  function renderMessageText(
    messageText: string,
    mentionIds: string[],
  ) {
    const names = mentionIds
      .map((id) => memberUsernames[id])
      .filter((name): name is string => Boolean(name))
      .sort((a, b) => b.length - a.length)

    if (names.length === 0) return messageText

    const pattern = new RegExp(
      `(@(?:${names.map(escapeRegExp).join('|')}))(?=$|\\s|[.,!?;:])`,
      'g',
    )

    return messageText.split(pattern).map((part, index) => {
      if (names.some((name) => part === `@${name}`)) {
        return (
          <span
            key={`${index}-${part}`}
            className="chat-window__mention"
          >
            {part}
          </span>
        )
      }

      return part
    })
  }

  async function handleSend(
    event: React.FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault()

    const messageText = text.trim()

    if (!messageText || isSending) return

    setIsSending(true)
    setSendError('')

    try {
      const mentions = selectedMentions
        .filter((mention) =>
          messageText.includes(`@${mention.username}`),
        )
        .map((mention) => mention.id)

      const result = pendingRecipientUserId
        ? await sendMessage({
            text: messageText,
            recipientUserId: pendingRecipientUserId,
          })
        : await sendMessage({
            text: messageText,
            chatId: chat.id,
            mentions,
          })

      if (pendingRecipientUserId) {
        setPendingRecipientUserId(null)

        window.dispatchEvent(
          new Event('amini:chats-updated'),
        )
      }

      setText('')
      setSelectedMentions([])
      setMentionContext(null)

      if ('queued' in result && result.queued) {
        window.dispatchEvent(
          new Event('amini:message-stored'),
        )
      }
    } catch (sendError) {
      setSendError(
        sendError instanceof Error
          ? sendError.message
          : 'Не удалось отправить сообщение',
      )
    } finally {
      setIsSending(false)
    }
  }

  async function handleFileSelect(
    event: React.ChangeEvent<HTMLInputElement>,
  ) {
    const file = event.target.files?.[0]

    event.target.value = ''

    if (!file || isSending) return

    if (pendingRecipientUserId) {
      setSendError(
        'Сначала отправьте обычное сообщение, чтобы создать личный чат',
      )
      return
    }

    setIsSending(true)
    setSendError('')

    try {
      await sendFile({
        file,
        chatId: chat.id,
      })
    } catch (sendError) {
      setSendError(
        sendError instanceof Error
          ? sendError.message
          : 'Не удалось отправить файл',
      )
    } finally {
      setIsSending(false)
    }
  }

  async function handleDownloadFile(message: MessageRecord) {
    if (!message.decryptedFile || isDownloadingFileId !== null) return

    setIsDownloadingFileId(message.id)
    setSendError('')

    try {
      const bytes = await downloadAndDecryptFile(message)

      const blob = new Blob(
        [Uint8Array.from(bytes).buffer],
        { type: 'application/octet-stream' },
      )

      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')

      link.href = url
      link.download = message.decryptedFile.name
      document.body.appendChild(link)
      link.click()
      link.remove()

      window.setTimeout(() => {
        URL.revokeObjectURL(url)
      }, 1000)
    } catch (downloadError) {
      setSendError(
        downloadError instanceof Error
          ? downloadError.message
          : 'Не удалось скачать вложение',
      )
    } finally {
      setIsDownloadingFileId(null)
    }
  }

  function handleMessagesScroll() {
    const container = messagesContainerRef.current

    if (container) {
      const distanceToBottom =
        container.scrollHeight -
        container.scrollTop -
        container.clientHeight

      wasAtBottomRef.current = distanceToBottom <= 80
    }

    advanceReadBoundary()
  }

  const title =
    peerUser?.username ||
    (chat.type === 'direct' ? chat.peer_username : null) ||
    chat.title ||
    (chat.type === 'group' ? 'Групповой чат' : 'Личный чат')

  const mentionSuggestions = mentionContext
    ? mentionMembers.filter((member) => {
        const matches = member.username
          .toLowerCase()
          .startsWith(mentionContext.query.toLowerCase())

        const alreadySelected = selectedMentions.some(
          (mention) => mention.id === member.id,
        )

        return matches && !alreadySelected
      })
    : []

  return (
    <section className="chat-window">
      <header className="chat-window__header">
        <button
          type="button"
          className="chat-window__back"
          onClick={onBack}
          aria-label="Вернуться к списку чатов"
        >
          ←
        </button>

        <div className="chat-window__header-info">
          <button
            type="button"
            className="chat-window__title-button"
            onClick={onOpenChatInfo}
            title="Открыть информацию о чате"
          >
            <h2>{title}</h2>
          </button>

          <span>
            {chat.type === 'group' ? 'Группа' : 'Личный чат'}
          </span>
        </div>

        <button
          type="button"
          className="chat-window__search-button"
          onClick={onOpenMessageSearch}
          aria-label="Поиск по сообщениям"
          title="Поиск по сообщениям"
        >
          <svg
            viewBox="0 0 24 24"
            width="22"
            height="22"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-4-4" />
          </svg>
        </button>
      </header>

      <div
        ref={messagesContainerRef}
        className="chat-window__messages"
        aria-live="polite"
        onScroll={handleMessagesScroll}
      >
        {isLoading && (
          <p className="chat-window__notice">
            Загружаем сообщения...
          </p>
        )}

        {isLoadingOlder && (
          <p className="chat-window__history-loader">
            Загружаем предыдущие сообщения...
          </p>
        )}

        {error && (
          <p className="chat-window__error" role="alert">
            {error}
          </p>
        )}

        {!isLoading && !error && messages.length === 0 && (
          <p className="chat-window__notice">
            Пока нет сообщений. Напишите первым!
          </p>
        )}

        {messages.map((message) => {
          const isOwn = message.sender_id === currentUserId
          const isSearchTarget = message.id === selectedMessageId
          const messageText =
            message.decryptedText ??
            (message.decryptionStatus === 'unavailable'
              ? 'Сообщение недоступно на этом устройстве'
              : message.decryptionStatus === 'unsupported'
                ? 'Неподдерживаемый формат сообщения'
                : 'Не удалось расшифровать сообщение')

          return (
            <article
              key={message.id}
              data-seq={message.seq}
              data-message-id={message.id}
              className={`chat-window__message ${
                isOwn
                  ? 'chat-window__message--own'
                  : 'chat-window__message--incoming'
              } ${
                isSearchTarget
                  ? 'chat-window__message--search-target'
                  : ''
              }`}
            >
              {message.type === 'file' ? (
                message.decryptedFile ? (
                  <div className="chat-window__file">
                    <span className="chat-window__file-name">
                      {message.decryptedFile.name}
                    </span>

                    <span className="chat-window__file-size">
                      {formatFileSize(message.decryptedFile.size)}
                    </span>

                    <button
                      type="button"
                      disabled={isDownloadingFileId !== null}
                      onClick={() => void handleDownloadFile(message)}
                    >
                      {isDownloadingFileId === message.id
                        ? 'Скачивание...'
                        : 'Скачать'}
                    </button>
                  </div>
                ) : (
                  <p>
                    {message.decryptionStatus === 'unavailable'
                      ? 'Вложение недоступно на этом устройстве'
                      : 'Не удалось расшифровать вложение'}
                  </p>
                )
              ) : (
                <p>
                  {renderMessageText(
                    messageText,
                    message.mentions ?? [],
                  )}
                </p>
              )}

              <span className="chat-window__message-meta">
                {new Date(message.created_at).toLocaleTimeString(
                  [],
                  { hour: '2-digit', minute: '2-digit' },
                )}
                {isOwn && (
                  <>
                    {' · '}
                    {'localSendStatus' in message &&
                    message.localSendStatus === 'pending'
                      ? 'Отправляется'
                      : 'localSendStatus' in message &&
                          message.localSendStatus === 'failed'
                        ? 'Не отправлено'
                        : message.status ?? 'Отправлено'}
                  </>
                )}
              </span>
            </article>
          )
        })}
      </div>

      <form
        ref={formRef}
        className="chat-window__composer"
        onSubmit={handleSend}
      >
        <div className="chat-window__composer-field">
          {mentionContext && mentionSuggestions.length > 0 && (
            <div className="chat-window__mention-suggestions">
              {mentionSuggestions.map((member) => (
                <button
                  key={member.id}
                  type="button"
                  className="chat-window__mention-option"
                  onClick={() => handleSelectMention(member)}
                >
                  @{member.username}
                </button>
              ))}
            </div>
          )}

          {mentionContext &&
            mentionSuggestions.length === 0 &&
            mentionContext.query && (
              <div className="chat-window__mention-empty">
                Участники не найдены
              </div>
            )}

          <textarea
            value={text}
            onChange={handleTextChange}
            onKeyDown={handleTextKeyDown}
            placeholder="Введите сообщение..."
            maxLength={4000}
            rows={2}
            disabled={isSending}
            aria-label="Текст сообщения"
          />
        </div>

        <input
          ref={fileInputRef}
          className="chat-window__file-input"
          type="file"
          accept="image/png,image/jpeg,image/gif,image/webp,application/pdf,text/plain,application/zip"
          onChange={handleFileSelect}
          disabled={isSending || Boolean(pendingRecipientUserId)}
          aria-label="Выбрать файл"
        />

        <button
          type="button"
          className="chat-window__attach"
          onClick={() => fileInputRef.current?.click()}
          disabled={isSending || Boolean(pendingRecipientUserId)}
          title={
            pendingRecipientUserId
              ? 'Сначала отправьте сообщение, чтобы создать чат'
              : 'Прикрепить файл'
          }
          aria-label="Прикрепить файл"
        >
          Прикрепить
        </button>

        <button
          type="submit"
          disabled={!text.trim() || isSending}
        >
          {isSending ? 'Отправка...' : 'Отправить'}
        </button>
      </form>

      {sendError && (
        <p
          className="chat-window__error chat-window__send-error"
          role="alert"
        >
          {sendError}
        </p>
      )}
    </section>
  )
}

export default ChatWindow