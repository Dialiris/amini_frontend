
import { useState } from 'react'
import type { FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'

import { useAuth } from '../../../app/providers/auth-context'
import { getCurrentSession } from '../../auth/model/session'
import { createGroup } from '../api/create-group'
import { getChats } from '../api/get-chats'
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

  const [isGroupDialogOpen, setIsGroupDialogOpen] = useState(false)
  const [groupName, setGroupName] = useState('')
  const [groupSearch, setGroupSearch] = useState('')
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([])
  const [isCreatingGroup, setIsCreatingGroup] = useState(false)
  const [groupError, setGroupError] = useState('')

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

  function openGroupDialog() {
    setGroupName('')
    setGroupSearch('')
    setSelectedMemberIds([])
    setGroupError('')
    setIsGroupDialogOpen(true)
    void searchUsers('')
  }

  function closeGroupDialog() {
    if (isCreatingGroup) return

    setIsGroupDialogOpen(false)
    setGroupError('')
  }

  function toggleGroupMember(memberId: string) {
    setSelectedMemberIds((current) => {
      if (current.includes(memberId)) {
        return current.filter((id) => id !== memberId)
      }

      if (current.length >= 49) {
        setGroupError(
          'В группе может быть не более 49 дополнительных участников',
        )
        return current
      }

      setGroupError('')
      return [...current, memberId]
    })
  }

  async function handleCreateGroup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setGroupError('')

    const normalizedName = groupName.trim()
    const nameLength = Array.from(normalizedName).length

    if (nameLength < 1 || nameLength > 100) {
      setGroupError('Название должно содержать от 1 до 100 символов')
      return
    }

    if (selectedMemberIds.length > 49) {
      setGroupError(
        'В группе может быть не более 49 дополнительных участников',
      )
      return
    }

    setIsCreatingGroup(true)

    try {
      const result = await createGroup(normalizedName, selectedMemberIds)

      setIsGroupDialogOpen(false)
      setGroupName('')
      setSelectedMemberIds([])
      onTabChange('chats')
      onSearch('')

      window.dispatchEvent(new Event('amini:chats-updated'))

      try {
        const response = await getChats()
        const createdChat = response.items.find(
          (chat) => chat.id === result.chat_id,
        )

        if (createdChat) {
          onSelectChat(createdChat)
        } else {
          setError('Группа создана, но не удалось найти её в списке чатов')
        }
      } catch {
        setError('Группа создана, но не удалось обновить список чатов')
      }
    } catch (createError) {
      setGroupError(
        createError instanceof Error
          ? createError.message
          : 'Не удалось создать группу',
      )
    } finally {
      setIsCreatingGroup(false)
    }
  }

  function handleGroupSearch(value: string) {
    setGroupSearch(value)
    void searchUsers(value)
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

  const selectableUsers = users.filter(
    (candidate) => candidate.id !== user?.id,
  )

  const searchPlaceholder =
    activeTab === 'chats' ? 'Поиск по чатам' : 'Поиск пользователей'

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
          placeholder={searchPlaceholder}
          value={searchValue}
          onChange={(event) => handleSearch(event.target.value)}
          aria-label={searchPlaceholder}
        />
      </div>

      <SidebarTabs
        activeTab={activeTab}
        onTabChange={handleTabChange}
      />

      {activeTab === 'chats' && (
        <button
          type="button"
          className="sidebar__create-group"
          onClick={openGroupDialog}
        >
          Создать группу
        </button>
      )}

      <div className="sidebar__list">
        {activeTab === 'chats' ? (
          <ChatList
            chats={chats}
            isLoading={isLoadingChats}
            error={chatsError}
            selectedChatId={selectedChatId}
            searchQuery={searchValue}
            onSelect={(chatId) => {
              const selectedChat = chats.find(
                (chat) => chat.id === chatId,
              )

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

      {isGroupDialogOpen && (
        <div className="group-dialog-overlay">
          <section
            className="group-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="group-dialog-title"
          >
            <header className="group-dialog__header">
              <h2 id="group-dialog-title">Новая группа</h2>
              <button
                type="button"
                className="group-dialog__close"
                onClick={closeGroupDialog}
                disabled={isCreatingGroup}
                aria-label="Закрыть"
              >
                ×
              </button>
            </header>

            <form
              className="group-dialog__form"
              onSubmit={handleCreateGroup}
            >
              <label
                className="group-dialog__label"
                htmlFor="group-name"
              >
                Название группы
              </label>

              <input
                id="group-name"
                className="group-dialog__input"
                type="text"
                value={groupName}
                onChange={(event) => setGroupName(event.target.value)}
                placeholder="Введите название"
                autoComplete="off"
                disabled={isCreatingGroup}
                required
              />

              <label
                className="group-dialog__label"
                htmlFor="group-member-search"
              >
                Добавить участников
              </label>

              <input
                id="group-member-search"
                className="group-dialog__input"
                type="search"
                value={groupSearch}
                onChange={(event) => handleGroupSearch(event.target.value)}
                placeholder="Поиск пользователей"
                autoComplete="off"
                disabled={isCreatingGroup}
              />

              <p className="group-dialog__counter">
                Выбрано: {selectedMemberIds.length} из 49
              </p>

              <div className="group-dialog__users">
                {isLoadingUsers ? (
                  <p className="group-dialog__message">
                    Загружаем пользователей...
                  </p>
                ) : usersError ? (
                  <p className="group-dialog__message group-dialog__message--error">
                    {usersError}
                  </p>
                ) : selectableUsers.length === 0 ? (
                  <p className="group-dialog__message">
                    Пользователи не найдены
                  </p>
                ) : (
                  selectableUsers.map((candidate) => {
                    const isSelected = selectedMemberIds.includes(
                      candidate.id,
                    )

                    return (
                      <button
                        key={candidate.id}
                        type="button"
                        className={`group-dialog__user ${
                          isSelected ? 'is-selected' : ''
                        }`}
                        onClick={() => toggleGroupMember(candidate.id)}
                        disabled={
                          isCreatingGroup ||
                          (!isSelected && selectedMemberIds.length >= 49)
                        }
                      >
                        <span className="group-dialog__user-name">
                          {candidate.username}
                        </span>
                        <span className="group-dialog__user-check">
                          {isSelected ? '✓' : '+'}
                        </span>
                      </button>
                    )
                  })
                )}
              </div>

              {groupError && (
                <p className="group-dialog__error" role="alert">
                  {groupError}
                </p>
              )}

              <div className="group-dialog__actions">
                <button
                  type="button"
                  className="group-dialog__cancel"
                  onClick={closeGroupDialog}
                  disabled={isCreatingGroup}
                >
                  Отмена
                </button>

                <button
                  type="submit"
                  className="group-dialog__submit"
                  disabled={isCreatingGroup || !groupName.trim()}
                >
                  {isCreatingGroup ? 'Создаём...' : 'Создать группу'}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  )
}

export default Sidebar
