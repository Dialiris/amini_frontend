
import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react'

import { getCurrentSession } from '../../auth/model/session'
import { getChatDetails } from '../api/get-chat-details'
import { sendMessage } from '../api/send-message'
import { getActiveWebSocketClient } from '../../../services/websocket/websocket-instance'
import { useChatMessages } from '../hooks/useChatMessages'

import type { Chat } from '../types/chat'
import type { MessengerUser } from '../types/user'

import './ChatWindow.css'

interface ChatWindowProps {
  chat: Chat
  recipientUserId: string | null
  peerUser: MessengerUser | null
  onOpenProfile: () => void
  onBack: () => void
}

function ChatWindow({
  chat,
  recipientUserId,
  peerUser,
  onOpenProfile,
  onBack,
}: ChatWindowProps) {
  const { messages, isLoading, error } = useChatMessages(chat.id)

  const [text, setText] = useState('')
  const [isSending, setIsSending] = useState(false)
  const [sendError, setSendError] = useState('')
  const [pendingRecipientUserId, setPendingRecipientUserId] =
    useState(recipientUserId)
  const [lastReadSeq, setLastReadSeq] = useState<number | null>(null)

  const messagesContainerRef = useRef<HTMLDivElement>(null)
  const lastReadSeqRef = useRef<number | null>(null)
  const visibleMessageSeqs = useRef(new Set<number>())
  const readInProgress = useRef(false)

  const currentUserId = getCurrentSession()?.user?.id

  useEffect(() => {
    let active = true

    lastReadSeqRef.current = null
    visibleMessageSeqs.current.clear()
    readInProgress.current = false

    async function loadReadPosition() {
      if (!currentUserId || pendingRecipientUserId) return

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

        const initialSeq = Math.max(
          member.last_read_seq,
          member.visible_from_seq - 1,
        )

        lastReadSeqRef.current = initialSeq
        setLastReadSeq(initialSeq)
      } catch (error) {
        console.error(
          'Не удалось загрузить позицию прочтения:',
          error,
        )
      }
    }

    void loadReadPosition()

    return () => {
      active = false
    }
  }, [chat.id, currentUserId, pendingRecipientUserId])

  // Продвигаем границу прочтения с учётом глобальной нумерации seq.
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

    // seq глобальный: пропуски между сообщениями одного чата нормальны.
    const orderedMessages = [...messages].sort(
      (a, b) => a.seq - b.seq,
    )

    for (const message of orderedMessages) {
      if (message.seq <= nextSeq) continue

      const isOwn = message.sender_id === currentUserId

      // Нельзя продвинуть границу через непросмотренное входящее сообщение.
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
    } catch (error) {
      console.error(
        'Не удалось отправить отметку прочтения:',
        error,
      )
    } finally {
      readInProgress.current = false
    }
  }, [chat.id, currentUserId, messages])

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

  async function handleSend(
    event: React.FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault()

    const messageText = text.trim()

    if (!messageText || isSending) return

    setIsSending(true)
    setSendError('')

    try {
      const result = pendingRecipientUserId
        ? await sendMessage({
            text: messageText,
            recipientUserId: pendingRecipientUserId,
          })
        : await sendMessage({
            text: messageText,
            chatId: chat.id,
          })

      if (pendingRecipientUserId) {
        setPendingRecipientUserId(null)

        window.dispatchEvent(
          new Event('amini:chats-updated'),
        )
      }

      // Очищаем поле и при обычной отправке, и при постановке в очередь.
      setText('')

      if ('queued' in result && result.queued) {
        window.dispatchEvent(
          new Event('amini:message-stored'),
        )
      }
    } catch (error) {
      setSendError(
        error instanceof Error
          ? error.message
          : 'Не удалось отправить сообщение',
      )
    } finally {
      setIsSending(false)
    }
  }

  function handleMessagesScroll() {
    advanceReadBoundary()
  }

  const title =
    peerUser?.username ||
    chat.title ||
    (chat.type === 'group' ? 'Групповой чат' : 'Личный чат')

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
          {peerUser ? (
            <button
              type="button"
              className="chat-window__title-button"
              onClick={onOpenProfile}
              title="Открыть профиль пользователя"
            >
              <h2>{title}</h2>
            </button>
          ) : (
            <h2>{title}</h2>
          )}

          <span>
            {chat.type === 'group' ? 'Группа' : 'Личный чат'}
          </span>
        </div>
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

          return (
            <article
              key={message.id}
              data-seq={message.seq}
              className={`chat-window__message ${
                isOwn
                  ? 'chat-window__message--own'
                  : 'chat-window__message--incoming'
              }`}
            >
              <p>
                {message.decryptedText ??
                  (message.decryptionStatus === 'unavailable'
                    ? 'Сообщение недоступно на этом устройстве'
                    : message.decryptionStatus === 'unsupported'
                      ? 'Неподдерживаемый формат сообщения'
                      : 'Не удалось расшифровать сообщение')}
              </p>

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

      <form className="chat-window__composer" onSubmit={handleSend}>
        <textarea
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder="Введите сообщение..."
          maxLength={4000}
          rows={2}
          disabled={isSending}
          aria-label="Текст сообщения"
        />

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
