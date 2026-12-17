
import type { GroupMemberRole } from '../api/add-group-member'
import { useCallback, useEffect, useState } from 'react'

import { getCurrentSession } from '../../auth/model/session'
import { getChatDetails } from '../api/get-chat-details'
import { getUsers } from '../api/get-users'
import { addGroupMember } from '../api/add-group-member'
import { removeGroupMember } from '../api/remove-group-member'
import { changeGroupMemberRole } from '../api/change-group-member-role'
import { updateChatNotifications } from '../api/update-chat-notifications'

import type { Chat } from '../types/chat'
import type { ChatDetails } from '../types/chat-details'
import type { MessengerUser } from '../types/user'

import './ChatInfoPanel.css'

interface ChatInfoPanelProps {
  chat: Chat
  peerUser: MessengerUser | null
  onBack: () => void
}

function ChatInfoPanel({
  chat,
  peerUser,
  onBack,
}: ChatInfoPanelProps) {
  const currentUserId = getCurrentSession()?.user?.id
  const shouldLoadDetails = chat.type === 'group' || !peerUser

  const [details, setDetails] = useState<ChatDetails | null>(null)
  const [isLoading, setIsLoading] = useState(shouldLoadDetails)
  const [isBusy, setIsBusy] = useState(false)
  const [error, setError] = useState('')
  const [searchValue, setSearchValue] = useState('')
  const [searchResults, setSearchResults] = useState<MessengerUser[]>([])
  const [hasSearched, setHasSearched] = useState(false)
  const [memberUsernames, setMemberUsernames] = useState<
    Record<string, string>
  >({})
  const [muteState, setMuteState] = useState<{
    chatId: string
    muted: boolean
  } | null>(null)
  const [isUpdatingNotifications, setIsUpdatingNotifications] =
    useState(false)

  const isMuted =
    muteState?.chatId === chat.id
      ? muteState.muted
      : chat.notifications_muted

  const loadDetails = useCallback(async () => {
    if (!shouldLoadDetails) return false

    setIsLoading(true)

    try {
      const result = await getChatDetails(chat.id)
      setDetails(result)
      setError('')
      return true
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : 'Не удалось загрузить информацию о чате',
      )
      return false
    } finally {
      setIsLoading(false)
    }
  }, [chat.id, shouldLoadDetails])

  useEffect(() => {
    if (!shouldLoadDetails) return

    let active = true

    getChatDetails(chat.id)
      .then((result) => {
        if (!active) return

        setDetails(result)
        setError('')
        setIsLoading(false)
      })
      .catch((loadError: unknown) => {
        if (!active) return

        setError(
          loadError instanceof Error
            ? loadError.message
            : 'Не удалось загрузить информацию о чате',
        )
        setIsLoading(false)
      })

    return () => {
      active = false
    }
  }, [chat.id, shouldLoadDetails])

  useEffect(() => {
    if (chat.type !== 'group') return

    let active = true

    async function loadUsernames() {
      const usernames: Record<string, string> = {}
      let cursor: string | undefined

      try {
        do {
          const response = await getUsers({
            limit: 50,
            cursor,
          })

          for (const user of response.items) {
            usernames[user.id] = user.username
          }

          cursor = response.next_cursor || undefined
        } while (cursor)

        if (active) {
          setMemberUsernames(usernames)
        }
      } catch {
        // Если загрузка имён не удалась, показываем ID.
      }
    }

    void loadUsernames()

    return () => {
      active = false
    }
  }, [chat.id, chat.type])

  const currentMember = details?.members.find(
    (member) => member.user_id === currentUserId,
  )

  const canManageMembers =
    currentMember?.role === 'owner' ||
    currentMember?.role === 'admin'

  const canManageRoles = currentMember?.role === 'owner'

  const memberIds = new Set(
    details?.members.map((member) => member.user_id) ?? [],
  )

  const directPeerId =
    chat.type === 'direct'
      ? details?.members.find(
          (member) => member.user_id !== currentUserId,
        )?.user_id
      : null

  async function handleToggleNotifications() {
    const nextMuted = !isMuted

    setIsUpdatingNotifications(true)
    setError('')

    try {
      await updateChatNotifications({
        chatId: chat.id,
        muted: nextMuted,
      })

      setMuteState({
        chatId: chat.id,
        muted: nextMuted,
      })

      window.dispatchEvent(new Event('amini:chats-updated'))
    } catch (updateError) {
      setError(
        updateError instanceof Error
          ? updateError.message
          : 'Не удалось изменить настройки уведомлений',
      )
    } finally {
      setIsUpdatingNotifications(false)
    }
  }

  async function handleSearch(
    event: React.FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault()

    const query = searchValue.trim()

    if (!query) {
      setSearchResults([])
      setHasSearched(false)
      return
    }

    setError('')

    try {
      const response = await getUsers({ q: query, limit: 20 })

      setSearchResults(
        response.items.filter(
          (user) =>
            !memberIds.has(user.id) &&
            user.id !== currentUserId,
        ),
      )
      setHasSearched(true)
    } catch (searchError) {
      setError(
        searchError instanceof Error
          ? searchError.message
          : 'Не удалось выполнить поиск пользователей',
      )
    }
  }

  async function handleAddMember(userId: string) {
    setIsBusy(true)
    setError('')

    try {
      await addGroupMember({
        chatId: chat.id,
        userId,
      })

      setSearchResults((current) =>
        current.filter((user) => user.id !== userId),
      )

      await loadDetails()

      window.dispatchEvent(new Event('amini:chats-updated'))
    } catch (addError) {
      setError(
        addError instanceof Error
          ? addError.message
          : 'Не удалось добавить участника',
      )
    } finally {
      setIsBusy(false)
    }
  }

  async function handleRemoveMember(userId: string) {
    if (!window.confirm('Удалить этого участника из группы?')) {
      return
    }

    setIsBusy(true)
    setError('')

    try {
      await removeGroupMember({
        chatId: chat.id,
        userId,
      })

      await loadDetails()

      window.dispatchEvent(new Event('amini:chats-updated'))
    } catch (removeError) {
      setError(
        removeError instanceof Error
          ? removeError.message
          : 'Не удалось удалить участника',
      )
    } finally {
      setIsBusy(false)
    }
  }

  async function handleChangeRole(
    userId: string,
    role: GroupMemberRole,
  ) {
    setIsBusy(true)
    setError('')

    try {
      await changeGroupMemberRole({
        chatId: chat.id,
        userId,
        role,
      })

      await loadDetails()

      window.dispatchEvent(new Event('amini:chats-updated'))
    } catch (changeError) {
      setError(
        changeError instanceof Error
          ? changeError.message
          : 'Не удалось изменить роль участника',
      )
    } finally {
      setIsBusy(false)
    }
  }

  const panelTitle =
    chat.type === 'group'
      ? chat.title || 'Групповой чат'
      : peerUser?.username || 'Личный чат'

  return (
    <section className="chat-info-panel">
      <header className="chat-info-panel__header">
        <button
          type="button"
          className="chat-info-panel__back"
          onClick={onBack}
          aria-label="Закрыть информацию о чате"
        >
          <span className="chat-info-panel__back-arrow">←</span>
          <span className="chat-info-panel__close">×</span>
        </button>

        <h2>Информация о чате</h2>
      </header>

      <div className="chat-info-panel__content">
        <div className="chat-info-panel__avatar">
          {panelTitle.charAt(0).toUpperCase()}
        </div>

        <h3 className="chat-info-panel__title">
          {panelTitle}
        </h3>

        <p className="chat-info-panel__caption">
          {chat.type === 'group' ? 'Групповой чат' : 'Личный чат'}
        </p>

        <div className="chat-info-panel__section chat-info-panel__notifications">
          <h4>Уведомления</h4>

          <div className="chat-info-panel__notification-row">
            <div>
              <strong>
                {isMuted ? 'Уведомления отключены' : 'Уведомления включены'}
              </strong>
              <p>
                {isMuted
                  ? 'Вы не будете получать уведомления об обычных сообщениях этого чата.'
                  : 'Вы будете получать уведомления о новых сообщениях этого чата.'}
              </p>
            </div>

            <button
              type="button"
              className="chat-info-panel__notification-toggle"
              onClick={() => void handleToggleNotifications()}
              disabled={isUpdatingNotifications}
              aria-pressed={!isMuted}
            >
              {isUpdatingNotifications
                ? 'Сохранение…'
                : isMuted
                  ? 'Включить'
                  : 'Отключить'}
            </button>
          </div>

          <p className="chat-info-panel__notification-hint">
            Упоминания вас могут приходить даже при отключённых уведомлениях.
          </p>
        </div>

        {chat.type === 'direct' && peerUser && (
          <div className="chat-info-panel__details">
            <div className="chat-info-panel__detail">
              <span>Имя пользователя</span>
              <strong>{peerUser.username}</strong>
            </div>

            <div className="chat-info-panel__detail">
              <span>ID пользователя</span>
              <strong>{peerUser.id}</strong>
            </div>

            <div className="chat-info-panel__detail">
              <span>Статус</span>
              <strong>
                {peerUser.online ? 'В сети' : 'Не в сети'}
              </strong>
            </div>
          </div>
        )}

        {chat.type === 'direct' && !peerUser && (
          <>
            {isLoading && (
              <p className="chat-info-panel__notice">
                Загружаем информацию...
              </p>
            )}

            {directPeerId && (
              <div className="chat-info-panel__details">
                <div className="chat-info-panel__detail">
                  <span>ID собеседника</span>
                  <strong>{directPeerId}</strong>
                </div>
              </div>
            )}
          </>
        )}

        {chat.type === 'group' && (
          <>
            {isLoading && (
              <p className="chat-info-panel__notice">
                Загружаем участников...
              </p>
            )}

            {details && (
              <>
                <div className="chat-info-panel__section">
                  <h4>
                    Участники ({details.members.length})
                  </h4>

                  <ul className="chat-info-panel__members">
                    {details.members.map((member) => {
                      const username =
                        member.user_id === currentUserId
                          ? 'Вы'
                          : memberUsernames[member.user_id] ??
                            member.user_id

                      return (
                        <li key={member.user_id}>
                          <div className="chat-info-panel__member-info">
                            <strong>{username}</strong>

                            <span>
                              {member.role === 'owner'
                                ? 'Владелец'
                                : member.role === 'admin'
                                  ? 'Администратор'
                                  : 'Участник'}
                            </span>
                          </div>

                          {canManageRoles &&
                            member.role !== 'owner' &&
                            member.user_id !== currentUserId && (
                              <label className="chat-info-panel__role">
                                <span className="chat-info-panel__role-label">
                                  Роль
                                </span>

                                <select
                                  value={member.role}
                                  disabled={isBusy}
                                  aria-label={`Роль участника ${username}`}
                                  onChange={(event) =>
                                    void handleChangeRole(
                                      member.user_id,
                                      event.target.value as GroupMemberRole,
                                    )
                                  }
                                >
                                  <option value="member">
                                    Участник
                                  </option>
                                  <option value="admin">
                                    Администратор
                                  </option>
                                </select>
                              </label>
                            )}

                          {canManageMembers &&
                            member.role !== 'owner' && (
                              <button
                                type="button"
                                className="chat-info-panel__remove"
                                disabled={isBusy}
                                onClick={() =>
                                  void handleRemoveMember(member.user_id)
                                }
                              >
                                Удалить
                              </button>
                            )}
                        </li>
                      )
                    })}
                  </ul>
                </div>

                {canManageMembers && (
                  <div className="chat-info-panel__section">
                    <h4>Добавить участника</h4>

                    <form
                      className="chat-info-panel__search"
                      onSubmit={handleSearch}
                    >
                      <input
                        value={searchValue}
                        onChange={(event) =>
                          setSearchValue(event.target.value)
                        }
                        placeholder="Имя пользователя"
                        aria-label="Поиск пользователей"
                      />

                      <button
                        type="submit"
                        disabled={!searchValue.trim() || isBusy}
                      >
                        Найти
                      </button>
                    </form>

                    {hasSearched && searchResults.length === 0 && (
                      <p className="chat-info-panel__notice">
                        Пользователи не найдены
                      </p>
                    )}

                    {searchResults.length > 0 && (
                      <ul className="chat-info-panel__results">
                        {searchResults.map((user) => (
                          <li key={user.id}>
                            <div>
                              <strong>{user.username}</strong>
                              <span>{user.id}</span>
                            </div>

                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                void handleAddMember(user.id)
                              }
                            >
                              Добавить
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </>
            )}
          </>
        )}

        {error && (
          <p className="chat-info-panel__error" role="alert">
            {error}
          </p>
        )}
      </div>
    </section>
  )
}

export default ChatInfoPanel
