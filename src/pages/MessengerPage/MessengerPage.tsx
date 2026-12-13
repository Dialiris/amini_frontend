
import { useState } from 'react'

import { getCurrentSession } from '../../features/auth/model/session'
import type { Chat } from '../../features/messenger/types/chat'
import type { MessengerUser } from '../../features/messenger/types/user'

import MessengerLayout from '../../features/messenger/components/MessengerLayout'
import Sidebar from '../../features/messenger/components/Sidebar'
import UserProfile from '../../features/messenger/components/UserProfile'

import './MessengerPage.css'

type SidebarTab = 'chats' | 'users'

function MessengerPage() {
  const [activeTab, setActiveTab] = useState<SidebarTab>('chats')
  const [searchValue, setSearchValue] = useState('')
  const [selectedChat, setSelectedChat] = useState<Chat | null>(null)
  const [selectedUser, setSelectedUser] = useState<MessengerUser | null>(null)
  const [isMyProfileOpen, setIsMyProfileOpen] = useState(false)

  const currentUser = getCurrentSession()?.user

  function handleSelectChat(chat: Chat) {
    setSelectedChat(chat)
    setSelectedUser(null)
    setIsMyProfileOpen(false)
  }

  function handleSelectUser(user: MessengerUser) {
    setSelectedUser(user)
    setSelectedChat(null)
    setIsMyProfileOpen(false)
  }

  function handleOpenMyProfile() {
    setSelectedUser(null)
    setIsMyProfileOpen(true)
  }

  function handleBack() {
    setSelectedChat(null)
    setSelectedUser(null)
    setIsMyProfileOpen(false)
  }

  const profileUser: MessengerUser | null = isMyProfileOpen && currentUser
    ? {
        ...currentUser,
        online: true,
      }
    : selectedUser

  return (
    <MessengerLayout
      isProfileOpen={Boolean(profileUser)}
      isChatOpen={Boolean(selectedChat)}      
      sidebar={
        <Sidebar
          activeTab={activeTab}
          onTabChange={setActiveTab}
          searchValue={searchValue}
          onSearch={setSearchValue}
          selectedChatId={selectedChat?.id ?? null}
          onSelectChat={handleSelectChat}
          onSelectUser={handleSelectUser}
          onOpenMyProfile={handleOpenMyProfile}
        />
      }
      profile={
        profileUser ? (
          <UserProfile
            user={profileUser}
            isCurrentUser={isMyProfileOpen}
            onBack={handleBack}
          />
        ) : null
      }
    >
      
{selectedChat ? (
  <div className="chat-placeholder">
    <header className="chat-placeholder__header">
      <button
        type="button"
        className="chat-placeholder__back"
        onClick={handleBack}
        aria-label="Вернуться к списку"
      >
        ←
      </button>

      <h2>
        {selectedChat.title ||
          (selectedChat.type === 'group' ? 'Групповой чат' : 'Личный чат')}
              </h2>
            </header>

            <div className="chat-placeholder__content">
              <p>Переписка будет доступна на следующем этапе разработки.</p>
            </div>
          </div>
        ) : (
        <div className="messenger-empty">
          <div className="messenger-empty__content">
            <h2>Добро пожаловать в Amini</h2>
            <p>
              Выберите чат или пользователя, чтобы начать общение.
            </p>
          </div>
        </div>
      )}
    </MessengerLayout>
  )
}

export default MessengerPage
