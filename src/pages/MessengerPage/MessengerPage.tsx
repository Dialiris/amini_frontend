
import { useState } from 'react'

import { getCurrentSession } from '../../features/auth/model/session'
import { getChats } from '../../features/messenger/api/get-chats'

import type { Chat } from '../../features/messenger/types/chat'
import type { MessengerUser } from '../../features/messenger/types/user'

import MessengerLayout from '../../features/messenger/components/MessengerLayout'
import Sidebar from '../../features/messenger/components/Sidebar'
import UserProfile from '../../features/messenger/components/UserProfile'
import ChatInfoPanel from '../../features/messenger/components/ChatInfoPanel'
import ChatWindow from '../../features/messenger/components/ChatWindow'

import './MessengerPage.css'

type SidebarTab = 'chats' | 'users'

async function getDirectChatId(
  firstUserId: string,
  secondUserId: string,
): Promise<string> {
  const sortedIds = [firstUserId, secondUserId].sort()
  const value = `${sortedIds[0]}:${sortedIds[1]}`

  const hash = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(value),
  )

  return Array.from(new Uint8Array(hash))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')
}

function MessengerPage() {
  const [activeTab, setActiveTab] = useState<SidebarTab>('chats')
  const [searchValue, setSearchValue] = useState('')
  const [selectedChat, setSelectedChat] = useState<Chat | null>(null)
  const [chatPeer, setChatPeer] = useState<MessengerUser | null>(null)
  const [selectedUser, setSelectedUser] = useState<MessengerUser | null>(null)
  const [recipientUserId, setRecipientUserId] = useState<string | null>(null)
  const [isMyProfileOpen, setIsMyProfileOpen] = useState(false)
  const [isChatInfoOpen, setIsChatInfoOpen] = useState(false)
  const [selectionError, setSelectionError] = useState('')

  const currentUser = getCurrentSession()?.user

  function handleSelectChat(chat: Chat) {
    setSelectedChat(chat)
    setChatPeer(null)
    setRecipientUserId(null)
    setSelectedUser(null)
    setIsMyProfileOpen(false)
    setIsChatInfoOpen(false)
    setSelectionError('')
  }

  async function handleSelectUser(user: MessengerUser) {
    if (!currentUser?.id || user.id === currentUser.id) return

    setSelectionError('')
    setSelectedUser(null)
    setIsMyProfileOpen(false)
    setIsChatInfoOpen(false)

    try {
      const chatId = await getDirectChatId(currentUser.id, user.id)
      const response = await getChats()

      const existingChat = response.items.find(
        (chat) => chat.type === 'direct' && chat.id === chatId,
      )

      const chat: Chat = existingChat ?? {
        id: chatId,
        type: 'direct',
        title: user.username,
        created_by: currentUser.id,
        created_at: Date.now(),
        unread_count: 0,
        notifications_muted: false,
      }

      setSelectedChat(chat)
      setChatPeer(user)
      setRecipientUserId(existingChat ? null : user.id)
    } catch (error) {
      setSelectionError(
        error instanceof Error
          ? error.message
          : 'Не удалось открыть диалог',
      )
    }
  }

  function handleOpenChatInfo() {
    setIsMyProfileOpen(false)
    setSelectedUser(null)
    setIsChatInfoOpen(true)
  }

  function handleOpenMyProfile() {
    setSelectedChat(null)
    setChatPeer(null)
    setRecipientUserId(null)
    setSelectedUser(null)
    setIsChatInfoOpen(false)
    setIsMyProfileOpen(true)
  }

  function handleCloseProfile() {
    setSelectedUser(null)
    setIsMyProfileOpen(false)
    setIsChatInfoOpen(false)
  }

  function handleBack() {
    setSelectedChat(null)
    setChatPeer(null)
    setRecipientUserId(null)
    setSelectedUser(null)
    setIsMyProfileOpen(false)
    setIsChatInfoOpen(false)
    setSelectionError('')
  }

  const profileUser: MessengerUser | null =
    isMyProfileOpen && currentUser
      ? { ...currentUser, online: true }
      : selectedUser

  return (
    <MessengerLayout
      isProfileOpen={Boolean(profileUser) || isChatInfoOpen}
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
        isChatInfoOpen && selectedChat ? (
          <ChatInfoPanel
            chat={selectedChat}
            peerUser={chatPeer}
            onBack={handleCloseProfile}
          />
        ) : profileUser ? (
          <UserProfile
            user={profileUser}
            isCurrentUser={isMyProfileOpen}
            onBack={handleCloseProfile}
          />
        ) : null
      }
    >
      {selectionError ? (
        <div className="messenger-empty">
          <p role="alert">{selectionError}</p>
        </div>
      ) : selectedChat ? (
        <ChatWindow
          key={selectedChat.id}
          chat={selectedChat}
          recipientUserId={recipientUserId}
          peerUser={chatPeer}
          onOpenChatInfo={handleOpenChatInfo}
          onBack={handleBack}
        />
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
