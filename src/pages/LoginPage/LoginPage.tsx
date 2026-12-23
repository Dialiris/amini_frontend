
import { useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'

import { loginUser } from '../../features/auth/api/login'
import { useAuth } from '../../app/providers/auth-context'
import { ApiError } from '../../services/api/api-error'

import './LoginPage.css'

function LoginPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const { authenticate } = useAuth()

  const [username, setUsername] = useState(
    location.state?.username ?? '',
  )
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [isLoading, setIsLoading] = useState(false)

  const successMessage = location.state?.message as
    | string
    | undefined

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')

    const normalizedUsername = username.trim()

    if (!normalizedUsername || !password) {
      setError('Введите имя пользователя и пароль')
      return
    }

    try {
      setIsLoading(true)

      let response

      try {
        response = await loginUser(normalizedUsername, password)
      } catch (requestError) {
        if (
          !(requestError instanceof ApiError) ||
          requestError.code !== 'TOKEN_INVALID'
        ) {
          throw requestError
        }

        response = await loginUser(normalizedUsername, password, true)
      }

      authenticate({
        accessToken: response.access_token,
        deviceId: response.device_id,
        user: response.user,
      })

      navigate('/messenger', { replace: true })
    } catch (requestError) {
      if (requestError instanceof ApiError) {
        switch (requestError.code) {
          case 'INVALID_CREDENTIALS':
            setError('Неверное имя пользователя или пароль')
            break
          case 'TOKEN_INVALID':
            setError('Не удалось зарегистрировать устройство. Попробуйте ещё раз.')
            break
          case 'DEVICE_LIMIT_EXCEEDED':
            setError('Достигнут лимит устройств. Необходимо проверить список устройств.')
            break
          case 'ACCOUNT_BLOCKED':
            setError('Аккаунт заблокирован')
            break
          case 'RATE_LIMITED':
            setError('Слишком много попыток входа. Попробуйте позже.')
            break
          default:
            setError(requestError.message)
        }
      } else if (requestError instanceof Error) {
        setError(requestError.message)
      } else {
        setError('Не удалось войти. Попробуйте ещё раз.')
      }
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-card">
        <header className="auth-brand">
          <div className="auth-logo">A</div>
          <h1>Добро пожаловать</h1>
          <p className="auth-subtitle">Войдите в свой аккаунт Amini</p>
        </header>

        {successMessage && (
          <p className="auth-success" role="status">
            {successMessage}
          </p>
        )}

        <form className="auth-form" onSubmit={handleSubmit} noValidate>
          <div className="auth-field">
            <label htmlFor="username">Имя пользователя</label>
            <input
              id="username"
              name="username"
              type="text"
              autoComplete="username"
              placeholder="Введите имя пользователя"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              disabled={isLoading}
              required
            />
          </div>

          <div className="auth-field">
            <label htmlFor="password">Пароль</label>
            <input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              placeholder="Введите пароль"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              disabled={isLoading}
              required
            />
          </div>

          {error && <p className="auth-error" role="alert">{error}</p>}

          <button className="auth-submit" type="submit" disabled={isLoading}>
            {isLoading ? 'Входим...' : 'Войти'}
          </button>
        </form>

        <p className="auth-footer">
          Нет аккаунта? <Link to="/register">Зарегистрироваться</Link>
        </p>
      </section>
    </main>
  )
}

export default LoginPage
