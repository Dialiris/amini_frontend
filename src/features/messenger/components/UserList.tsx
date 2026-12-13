
import type { MessengerUser } from '../types/user'

import './UserList.css'

interface UserListProps {
  users: MessengerUser[]
  currentUserId?: string
  selectedUserId: string | null
  isLoading: boolean
  error: string
  searchQuery: string
  onSelect: (user: MessengerUser) => void
}

function UserList({
  users,
  currentUserId,
  selectedUserId,
  isLoading,
  error,
  searchQuery,
  onSelect,
}: UserListProps) {
  if (isLoading) {
    return <p className="user-list__message">Загружаем пользователей...</p>
  }

  if (error) {
    return (
      <p className="user-list__message user-list__message--error" role="alert">
        {error}
      </p>
    )
  }

  const otherUsers = users.filter((user) => user.id !== currentUserId)

  if (otherUsers.length === 0) {
    return (
      <p className="user-list__message">
        {searchQuery.trim()
          ? 'Пользователь не найден'
          : 'Других пользователей пока нет'}
      </p>
    )
  }

  return (
    <div className="user-list">
      {otherUsers.map((user) => (
        <button
          key={user.id}
          type="button"
          className={`user-list__item ${
            selectedUserId === user.id ? 'is-active' : ''
          }`}
          onClick={() => onSelect(user)}
        >
          <span className="user-list__avatar">
            {user.username.charAt(0).toUpperCase()}
            <span
              className={`user-list__status ${
                user.online ? 'is-online' : ''
              }`}
            />
          </span>

          <span className="user-list__info">
            <span className="user-list__name">{user.username}</span>
            <span className="user-list__presence">
              {user.online ? 'В сети' : 'Не в сети'}
            </span>
          </span>
        </button>
      ))}
    </div>
  )
}

export default UserList
