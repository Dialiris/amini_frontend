import { setActiveWebSocketClient } from '../../services/websocket/websocket-instance'
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'

import { retryPendingMessages } from '../../features/messenger/api/retry-pending-messages'
import { refreshAccessToken } from '../../features/auth/api/refresh'
import { logoutUser } from '../../features/auth/api/logout'
import { syncAndStoreAllEvents } from '../../features/messenger/api/sync'
import {
  clearSession,
  getAccessToken,
  getCurrentSession,
  setSession,
  type AuthSession,
} from '../../features/auth/model/session'
import { ApiError } from '../../services/api/api-error'
import { WebSocketClient } from '../../services/websocket/websocket-client'
import { setupDeviceEncryption } from '../../features/messenger/api/device-key-setup'

import { AuthContext, type AuthStatus } from './auth-context'

interface AuthProviderProps {
  children: ReactNode
}

function dispatchOnlineList(userIds: string[]) {
  window.dispatchEvent(
    new CustomEvent('amini:online-list', {
      detail: {
        user_ids: userIds,
      },
    }),
  )
}

export function AuthProvider({ children }: AuthProviderProps) {
  const [status, setStatus] = useState<AuthStatus>('loading')
  const syncPromise = useRef<Promise<void> | null>(null)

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

  // Восстановление сессии после перезагрузки приложения.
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

    void restoreSession()

    return () => {
      isActive = false
    }
  }, [])

  // Подключение WebSocket после авторизации.
  useEffect(() => {
    if (status !== 'authenticated') return

    let isActive = true

    const client = new WebSocketClient({
      onAuthenticated: async (payload) => {
        const session = getCurrentSession()

        if (!session || !isActive) return

        if (
          (session.user && session.user.id !== payload.user_id) ||
          (session.deviceId && session.deviceId !== payload.device_id)
        ) {
          console.error(
            'WebSocket подтвердил другую пользовательскую сессию',
          )
          unauthenticate()
          return
        }

        // Сервер присылает актуальный список онлайн-пользователей
        // вместе с auth_ok. Применяем его сразу, не ожидая presence.
        dispatchOnlineList(
          Array.isArray(payload.online_list)
            ? payload.online_list
            : [],
        )

        // Сохраняем идентификатор устройства, подтверждённый сервером.
        setSession({
          ...session,
          deviceId: payload.device_id,
        })

        const accessToken = getAccessToken()

        if (!accessToken || !isActive) return

        try {
          await setupDeviceEncryption({
            userId: payload.user_id,
            deviceId: payload.device_id,
            accessToken,
          })
        } catch (error) {
          console.error(
            'Ошибка настройки шифрования устройства:',
            error,
          )

          window.dispatchEvent(
            new CustomEvent('amini:sync-ready', {
              detail: {
                userId: payload.user_id,
                deviceId: payload.device_id,
              },
            }),
          )

          void retryPendingMessages()
          return
        }

        if (!isActive) return

        if (syncPromise.current) {
          await syncPromise.current

          if (isActive) {
            void retryPendingMessages()
          }

          return
        }

        const syncTask = (async () => {
          try {
            const result = await syncAndStoreAllEvents({
              userId: payload.user_id,
              deviceId: payload.device_id,
              accessToken,
            })

            if (!isActive) return

            if (result.events.length > 0) {
              window.dispatchEvent(
                new CustomEvent('amini:sync-events', {
                  detail: result.events,
                }),
              )
            }

            window.dispatchEvent(
              new CustomEvent('amini:sync-ready', {
                detail: {
                  userId: payload.user_id,
                  deviceId: payload.device_id,
                },
              }),
            )
          } catch (error) {
            console.error('Ошибка синхронизации событий:', error)

            if (isActive) {
              window.dispatchEvent(
                new CustomEvent('amini:sync-error', {
                  detail: error,
                }),
              )
            }
          }
        })()

        syncPromise.current = syncTask

        try {
          await syncTask
        } finally {
          if (syncPromise.current === syncTask) {
            syncPromise.current = null
          }
        }

        if (isActive) {
          void retryPendingMessages()
        }
      },

      // Повторная авторизация на том же WebSocket после обновления токена.
      onReauthenticated: () => {
        if (isActive) {
          void retryPendingMessages()
        }
      },

      onMessage: (event) => {
        if (!isActive) return

        window.dispatchEvent(
          new CustomEvent('amini:websocket-event', {
            detail: event,
          }),
        )
      },

      onPresence: (payload) => {
        if (!isActive) return

        window.dispatchEvent(
          new CustomEvent('amini:presence', {
            detail: payload,
          }),
        )
      },

      onOnlineList: (payload) => {
        if (!isActive) return

        window.dispatchEvent(
          new CustomEvent('amini:online-list', {
            detail: payload,
          }),
        )
      },

      onAuthenticationError: (error) => {
        console.error('Ошибка авторизации WebSocket:', error)

        if (
          error instanceof ApiError &&
          (error.status === 401 || error.status === 403)
        ) {
          unauthenticate()
        }
      },

      onClose: (event) => {
        if (!isActive) return

        // При потере соединения нельзя продолжать показывать
        // сохранённые статусы online как актуальные.
        dispatchOnlineList([])

        if ([4401, 4403].includes(event.code)) {
          unauthenticate()
        }
      },

      onError: () => {
        console.error('Ошибка WebSocket-соединения')
      },
    })

    setActiveWebSocketClient(client)

    try {
      client.connect()
    } catch (error) {
      console.error('Не удалось подключить WebSocket:', error)
    }

    return () => {
      isActive = false
      setActiveWebSocketClient(null)
      client.close()
    }
  }, [status, unauthenticate])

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