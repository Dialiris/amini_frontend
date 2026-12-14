
import type { MessengerUser } from '../types/user'

import DevicesSection from './DevicesSection'

import './UserProfile.css'

interface UserProfileProps {
  user: MessengerUser
  isCurrentUser?: boolean
  onBack: () => void
}

function UserProfile({
  user,
  isCurrentUser = false,
  onBack,
}: UserProfileProps) {
  const registrationDate = new Date(user.created_at).toLocaleDateString(
    'ru-RU',
    {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    },
  )

  return (
    <section className="user-profile">
      <header className="user-profile__header">
        <button
          type="button"
          className="user-profile__back"
          onClick={onBack}
          aria-label="Закрыть профиль"
        >
          <span className="user-profile__back-arrow">←</span>
          <span className="user-profile__close-icon">×</span>
        </button>

        <h2>Профиль</h2>
      </header>

      <div className="user-profile__content">
        <div className="user-profile__avatar">
          {user.username.charAt(0).toUpperCase()}
        </div>

        <h3 className="user-profile__name">{user.username}</h3>

        <p className="user-profile__caption">
          {isCurrentUser ? 'Мой аккаунт' : 'Пользователь Amini'}
        </p>

        {!isCurrentUser && (
          <span
            className={`user-profile__status ${
              user.online ? 'is-online' : ''
            }`}
          >
            <span className="user-profile__status-dot" />
            {user.online ? 'В сети' : 'Не в сети'}
          </span>
        )}

        <div className="user-profile__details">
          <div className="user-profile__detail">
            <span className="user-profile__label">Имя пользователя</span>
            <span className="user-profile__value">{user.username}</span>
          </div>

          <div className="user-profile__detail">
            <span className="user-profile__label">ID пользователя</span>
            <span className="user-profile__value">{user.id}</span>
          </div>

          <div className="user-profile__detail">
            <span className="user-profile__label">Дата регистрации</span>
            <span className="user-profile__value">{registrationDate}</span>
          </div>
        </div>

        {isCurrentUser && <DevicesSection />}
      </div>
    </section>
  )
}

export default UserProfile
