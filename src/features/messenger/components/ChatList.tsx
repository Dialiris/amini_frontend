
import type { Chat } from '../types/chat'

import './ChatList.css'

interface ChatListProps {
  chats: Chat[]
  isLoading: boolean
  error: string
  selectedChatId: string | null
  searchQuery: string
  onSelect: (chatId: string) => void
}

function getChatTitle(chat: Chat): string {
  if (chat.type === 'group') {
    return chat.title || 'Групповой чат'
  }

  return chat.peer_username || chat.title || 'Личный чат'
}

function ChatList({
  chats,
  isLoading,
  error,
  selectedChatId,
  searchQuery,
  onSelect,
}: ChatListProps) {
  if (isLoading) {
    return <p className="chat-list__message">Загружаем чаты...</p>
  }

  if (error) {
    return (
      <p className="chat-list__message chat-list__message--error" role="alert">
        {error}
      </p>
    )
  }

  if (chats.length === 0) {
    return (
      <p className="chat-list__message">
        У вас пока нет чатов
      </p>
    )
  }

  const normalizedQuery = searchQuery.trim().toLocaleLowerCase()

  const filteredChats = chats.filter((chat) => {
    const title = getChatTitle(chat)

    const typeLabel =
      chat.type === 'group' ? 'Группа' : 'Личный чат'

    const searchableText = `${title} ${typeLabel}`.toLocaleLowerCase()

    return searchableText.includes(normalizedQuery)
  })

  if (filteredChats.length === 0) {
    return (
      <p className="chat-list__message">
        Чат не найден
      </p>
    )
  }

  return (
    <div className="chat-list">
      {filteredChats.map((chat) => {
        const title = getChatTitle(chat)

        return (
          <button
            key={chat.id}
            type="button"
            className={`chat-list__item ${
              selectedChatId === chat.id ? 'is-active' : ''
            }`}
            onClick={() => onSelect(chat.id)}
          >
            <span className="chat-list__avatar">
              {title.charAt(0).toUpperCase()}
            </span>

            <span className="chat-list__info">
              <span className="chat-list__title">{title}</span>
              <span className="chat-list__type">
                {chat.type === 'group' ? 'Группа' : 'Личный чат'}
              </span>
            </span>

            {chat.unread_count > 0 && (
              <span className="chat-list__unread">
                {chat.unread_count}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}

export default ChatList
