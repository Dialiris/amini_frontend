
import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'

import { registerUser } from '../../features/auth/api/register'
import { validateRegistration } from '../../features/auth/model/validation'

import type {
  RegistrationErrors,
  RegistrationFormValues,
} from '../../features/auth/types/auth'

import { ApiError } from '../../services/api/api-error'

import './RegisterPage.css'

function RegisterPage() {
  const navigate = useNavigate()

  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [consentAccepted, setConsentAccepted] = useState(false)

  const [errors, setErrors] = useState<RegistrationErrors>({})
  const [serverError, setServerError] = useState('')
  const [isLoading, setIsLoading] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setServerError('')

    const values: RegistrationFormValues = {
      username,
      password,
      consent: {
        accepted: consentAccepted,
        policy_version: '1.0',
      },
    }

    const validationErrors = validateRegistration(values)
    setErrors(validationErrors)

    if (Object.keys(validationErrors).length > 0) {
      return
    }

    try {
      setIsLoading(true)
      await registerUser(values)

      navigate('/login', {
        replace: true,
        state: {
          message: 'Регистрация прошла успешно. Теперь войдите в аккаунт.',
          username: username.trim(),
        },
      })
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.code === 'USERNAME_TAKEN') {
          setServerError('Это имя пользователя уже занято.')
        } else {
          setServerError(error.message)
        }
      } else if (error instanceof Error) {
        setServerError(error.message)
      } else {
        setServerError('Не удалось зарегистрироваться. Попробуйте ещё раз.')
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
          <h1>Создать аккаунт</h1>
          <p className="auth-subtitle">Присоединяйтесь к Amini</p>
        </header>

        <form className="auth-form" onSubmit={handleSubmit} noValidate>
          <div className="auth-field">
            <label htmlFor="username">Имя пользователя</label>
            <input
              id="username"
              name="username"
              type="text"
              autoComplete="username"
              placeholder="Придумайте имя пользователя"
              value={username}
              onChange={(event) => {
                setUsername(event.target.value)
                setErrors((previous) => ({
                  ...previous,
                  username: undefined,
                }))
                setServerError('')
              }}
              disabled={isLoading}
              aria-invalid={Boolean(errors.username)}
              aria-describedby={errors.username ? 'username-error' : undefined}
            />

            {errors.username && (
              <p id="username-error" className="auth-error" role="alert">
                {errors.username}
              </p>
            )}
          </div>

          <div className="auth-field">
            <label htmlFor="password">Пароль</label>
            <input
              id="password"
              name="password"
              type="password"
              autoComplete="new-password"
              placeholder="Придумайте пароль"
              value={password}
              onChange={(event) => {
                setPassword(event.target.value)
                setErrors((previous) => ({
                  ...previous,
                  password: undefined,
                }))
                setServerError('')
              }}
              disabled={isLoading}
              aria-invalid={Boolean(errors.password)}
              aria-describedby={errors.password ? 'password-error' : undefined}
            />

            {errors.password && (
              <p id="password-error" className="auth-error" role="alert">
                {errors.password}
              </p>
            )}
          </div>

          <div>
            <label className="auth-checkbox">
              <input
                id="consent"
                name="consent"
                type="checkbox"
                checked={consentAccepted}
                onChange={(event) => {
                  setConsentAccepted(event.target.checked)
                  setErrors((previous) => ({
                    ...previous,
                    consent: undefined,
                  }))
                }}
                disabled={isLoading}
              />
              <span>Я согласен(на) на обработку персональных данных</span>
            </label>

            {errors.consent && (
              <p className="auth-error" role="alert">
                {errors.consent}
              </p>
            )}
          </div>

          {serverError && (
            <p className="auth-error" role="alert">{serverError}</p>
          )}

          <button className="auth-submit" type="submit" disabled={isLoading}>
            {isLoading ? 'Регистрация...' : 'Зарегистрироваться'}
          </button>
        </form>

        <p className="auth-footer">
          Уже есть аккаунт? <Link to="/login">Войти</Link>
        </p>
      </section>
    </main>
  )
}

export default RegisterPage
