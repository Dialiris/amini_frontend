
import { useState } from 'react'
import type { FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'

import { useAuth } from '../../../app/providers/auth-context'
import { getCurrentSession } from '../../auth/model/session'
import { useMessengerData } from '../hooks/useMessengerData'
import type { MessengerUser } from '../types/user'
import type { Chat } from '../types/chat'

import ChatList from './ChatList'
import SidebarTabs from './SidebarTabs'
import UserList from './UserList'

import './Sidebar.css'

type SidebarTab = 'chats' | 'users'

interface SidebarProps {
  activeTab: SidebarTab
  onTabChange: (tab: SidebarTab) => void
  searchValue: string
  onSearch: (value: string) => void
  selectedChatId: string | null
  onSelectChat: (chat: Chat) => void
  onSelectUser: (user: MessengerUser) => void
  onOpenMyProfile: () => void
}

function Sidebar({
  activeTab,
  onTabChange,
  searchValue,
  onSearch,
  selectedChatId,
  onSelectChat,
  onSelectUser,
  onOpenMyProfile,
}: SidebarProps) {
  const { logout } = useAuth()
  const navigate = useNavigate()

  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState('')
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null)

  const user = getCurrentSession()?.user

  const {
    chats,
    users,
    isLoadingChats,
    isLoadingUsers,
    chatsError,
    usersError,
    searchUsers,
  } = useMessengerData()

  function handleSearch(value: string) {
    onSearch(value)

    if (activeTab === 'users') {
      void searchUsers(value)
    }
  }

  function handleTabChange(tab: SidebarTab) {
    onTabChange(tab)
    setSelectedUserId(null)

    if (tab === 'users') {
      void searchUsers(searchValue)
    }
  }

  function handleSelectUser(selected: MessengerUser) {
    setSelectedUserId(selected.id)
    onSelectUser(selected)
  }

  async function handleLogout() {
    setError('')
    setIsLoading(true)

    try {
      await logout()
      navigate('/login', { replace: true })
    } catch (logoutError) {
      setError(
        logoutError instanceof Error
          ? logoutError.message
          : 'Не удалось выйти из аккаунта',
      )
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="sidebar">
      <header className="sidebar__header">
        <h1 className="sidebar__logo">Amini</h1>
      </header>

      <button
        type="button"
        className="sidebar__profile"
        onClick={onOpenMyProfile}
      >
        <span className="sidebar__avatar">
          {user?.username?.charAt(0).toUpperCase() ?? '?'}
        </span>

        <span className="sidebar__profile-info">
          <span className="sidebar__username">
            {user?.username ?? 'Мой профиль'}
          </span>
          <span className="sidebar__profile-caption">
            Мой аккаунт
          </span>
        </span>
      </button>

      <div className="sidebar__search">
        <input
          id="messenger-search"
          name="messengerSearch"
          type="search"
          autoComplete="off"
          placeholder={
            activeTab === 'chats'
              ? 'Поиск по чатам'
              : 'Поиск пользователей'
          }
          value={searchValue}
          onChange={(event) => handleSearch(event.target.value)}
          aria-label="Поиск"
        />
      </div>

      <SidebarTabs
        activeTab={activeTab}
        onTabChange={handleTabChange}
      />

      <div className="sidebar__list">
        {activeTab === 'chats' ? (
          <ChatList
            chats={chats}
            isLoading={isLoadingChats}
            error={chatsError}
            selectedChatId={selectedChatId}
            searchQuery={searchValue}
            onSelect={(chatId) => {
              const selectedChat = chats.find((chat) => chat.id === chatId)

              if (selectedChat) {
                onSelectChat(selectedChat)
              }
            }}
          />
        ) : (
          <UserList
            users={users}
            currentUserId={user?.id}
            selectedUserId={selectedUserId}
            isLoading={isLoadingUsers}
            error={usersError}
            searchQuery={searchValue}
            onSelect={handleSelectUser}
          />
        )}
      </div>

      {error && (
        <p className="sidebar__error" role="alert">
          {error}
        </p>
      )}

      <footer className="sidebar__footer">
        <button
          type="button"
          className="sidebar__footer-button"
          onClick={() => navigate('/settings')}
        >
          Настройки
        </button>

        <button
          type="button"
          className="sidebar__footer-button sidebar__logout"
          onClick={handleLogout}
          disabled={isLoading}
        >
          {isLoading ? 'Выходим...' : 'Выйти'}
        </button>
      </footer>
    </div>
  )
}

export default Sidebar
