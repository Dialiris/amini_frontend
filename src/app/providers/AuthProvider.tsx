
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'

import { refreshAccessToken } from '../../features/auth/api/refresh'
import { logoutUser } from '../../features/auth/api/logout'
import {
  clearSession,
  getAccessToken,
  getCurrentSession,
  setSession,
  type AuthSession,
} from '../../features/auth/model/session'
import { ApiError } from '../../services/api/api-error'

import {
  AuthContext,
  type AuthStatus,
} from './auth-context'

interface AuthProviderProps {
  children: ReactNode
}

export function AuthProvider({ children }: AuthProviderProps) {
  const [status, setStatus] = useState<AuthStatus>(() =>
    getCurrentSession() ? 'authenticated' : 'loading',
  )

  const authenticate = useCallback((session: AuthSession) => {
    setSession(session)
    setStatus('authenticated')
  }, [])

  const unauthenticate = useCallback(() => {
    clearSession()
    setStatus('unauthenticated')
  }, [])

  const logout = useCallback(async () => {
    const accessToken = getAccessToken()

    if (!accessToken) {
      throw new Error('Не удалось получить токен текущей сессии')
    }

    await logoutUser(accessToken)

    clearSession()
    setStatus('unauthenticated')
  }, [])

  useEffect(() => {
    let isActive = true

    async function restoreSession() {
      try {
        const response = await refreshAccessToken()

        if (!isActive) return

        setSession({
          accessToken: response.access_token,
        })

        setStatus('authenticated')
      } catch (error) {
        if (!isActive) return

        clearSession()

        if (
          error instanceof ApiError &&
          (error.status === 401 || error.status === 403)
        ) {
          setStatus('unauthenticated')
          return
        }

        setStatus('error')
      }
    }

    restoreSession()

    return () => {
      isActive = false
    }
  }, [])

  const value = useMemo(
    () => ({
      status,
      isAuthenticated: status === 'authenticated',
      authenticate,
      unauthenticate,
      logout,
    }),
    [status, authenticate, unauthenticate, logout],
  )

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  )
}
