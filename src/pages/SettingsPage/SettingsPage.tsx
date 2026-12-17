import './SettingsPage.css'
import { useNavigate } from 'react-router-dom'

import { useAuth } from '../../app/providers/auth-context'
import { getCurrentSession } from '../../features/auth/model/session'

function SettingsPage() {
  const navigate = useNavigate()
  const { logout } = useAuth()
  const user = getCurrentSession()?.user

  async function handleLogout() {
    try {
      await logout()
      navigate('/login', { replace: true })
    } catch (error) {
      console.error('Не удалось выйти из аккаунта:', error)
    }
  }

  return (
    <main className="settings-page">
      <header className="settings-page__header">
        <button
          type="button"
          className="settings-page__back"
          onClick={() => navigate('/messenger')}
        >
          ← Назад
        </button>

        <h1>Настройки</h1>
        <p>Управление аккаунтом и безопасностью.</p>
      </header>

      <section className="settings-page__section">
        <h2>Аккаунт</h2>

        <div className="settings-page__item">
          <div>
            <h3>Имя пользователя</h3>
            <p>{user?.username ?? 'Не указано'}</p>
          </div>
        </div>
      </section>

      <section className="settings-page__section">
        <h2>Безопасность</h2>

        <button
          type="button"
          className="settings-page__item settings-page__button"
          onClick={() => navigate('/devices')}
        >
          <span>
            <strong>Устройства</strong>
            <small>Просмотр активных устройств и управление сессиями</small>
          </span>
          <span>→</span>
        </button>

        <div className="settings-page__item">
          <span>
            <strong>Резервное копирование ключей</strong>
            <small>Управление резервными копиями ключей шифрования</small>
          </span>
        </div>
      </section>

      <section className="settings-page__section">
        <h2>Сессия</h2>

        <button
          type="button"
          className="settings-page__logout"
          onClick={() => void handleLogout()}
        >
          Выйти из аккаунта
        </button>
      </section>
    </main>
  )
}

export default SettingsPage
