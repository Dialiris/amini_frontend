
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'

import { useAuth } from '../../app/providers/auth-context'

function MessengerPage() {
  const { logout } = useAuth()
  const navigate = useNavigate()

  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState('')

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
    <main>
      <h1>Amini</h1>
      <p>Главная страница мессенджера.</p>

      {error && <p role="alert">{error}</p>}

      <button
        type="button"
        onClick={handleLogout}
        disabled={isLoading}
      >
        {isLoading ? 'Выходим...' : 'Выйти из аккаунта'}
      </button>
    </main>
  )
}

export default MessengerPage
