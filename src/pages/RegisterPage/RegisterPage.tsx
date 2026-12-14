
import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'

import { registerUser } from '../../features/auth/api/register'
import { validateRegistration } from '../../features/auth/model/validation'

import type {
  RegistrationErrors,
  RegistrationFormValues,
} from '../../features/auth/types/auth'

import { ApiError } from '../../services/api/api-error'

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
    <main>
      <h1>Регистрация в Amini</h1>

      <form onSubmit={handleSubmit} noValidate>
        <div>
          <label htmlFor="username">Имя пользователя</label>

          <input
            id="username"
            name="username"
            type="text"
            autoComplete="username"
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
            <p id="username-error" role="alert">
              {errors.username}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="password">Пароль</label>

          <input
            id="password"
            name="password"
            type="password"
            autoComplete="new-password"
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
            <p id="password-error" role="alert">
              {errors.password}
            </p>
          )}
        </div>

        <div>
          <label>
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
            Я согласен(на) на обработку персональных данных
          </label>

          {errors.consent && (
            <p role="alert">{errors.consent}</p>
          )}
        </div>

        {serverError && (
          <p role="alert">{serverError}</p>
        )}

        <button type="submit" disabled={isLoading}>
          {isLoading ? 'Регистрация...' : 'Зарегистрироваться'}
        </button>
      </form>

      <p>
        Уже есть аккаунт? <Link to="/login">Войти</Link>
      </p>
    </main>
  )
}

export default RegisterPage
