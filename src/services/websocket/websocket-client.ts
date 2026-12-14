
import {
  getAccessToken,
  getCurrentSession,
  setSession,
} from '../../features/auth/model/session'
import { refreshAccessToken } from '../../features/auth/api/refresh'
import { WEBSOCKET_CONFIG } from './websocket-config'

import type {
  AuthOkPayload,
  OnlineListPayload,
  PresencePayload,
  WebSocketEvent,
} from './websocket-types'

interface WebSocketClientOptions {
  onOpen?: () => void
  onAuthenticated?: (payload: AuthOkPayload) => void
  onPresence?: (payload: PresencePayload) => void
  onOnlineList?: (payload: OnlineListPayload) => void
  onPong?: (payload: { time: number }) => void
  onMessage?: (event: WebSocketEvent) => void
  onClose?: (event: CloseEvent) => void
  onError?: () => void
  onAuthenticationError?: (error: unknown) => void
}

export class WebSocketClient {
  private socket: WebSocket | null = null
  private readonly options: WebSocketClientOptions
  private authenticated = false
  private reauthenticating = false
  private pingTimer: ReturnType<typeof setInterval> | null = null
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null
  private reconnectAttempts = 0
  private reconnectEnabled = false
  private isRefreshing = false

  constructor(options: WebSocketClientOptions = {}) {
    this.options = options
  }

  connect(): void {
    this.reconnectEnabled = true

    if (
      this.socket &&
      (this.socket.readyState === WebSocket.CONNECTING ||
        this.socket.readyState === WebSocket.OPEN)
    ) {
      return
    }

    this.clearReconnectTimer()

    const token = getAccessToken()

    if (!token) {
      this.reconnectEnabled = false
      throw new Error('Нет access token для подключения WebSocket')
    }

    const socket = new WebSocket(WEBSOCKET_CONFIG.url)

    this.socket = socket
    this.authenticated = false
    this.reauthenticating = false

    socket.onopen = () => {
      if (this.socket !== socket) return

      socket.send(
        JSON.stringify({
          type: 'auth',
          id: crypto.randomUUID(),
          payload: { token },
        }),
      )

      this.options.onOpen?.()
    }

    socket.onmessage = (message: MessageEvent<string>) => {
      if (this.socket !== socket) return

      let event: WebSocketEvent

      try {
        event = JSON.parse(message.data) as WebSocketEvent
      } catch {
        console.error('Получено некорректное WebSocket-сообщение')
        return
      }

      try {
        switch (event.type) {
          case 'auth_ok': {
            const isReauthentication = this.reauthenticating

            this.authenticated = true
            this.reauthenticating = false
            this.reconnectAttempts = 0
            this.startPing()

            if (!isReauthentication) {
              this.options.onAuthenticated?.(
                event.payload as AuthOkPayload,
              )
            }

            break
          }

          case 'presence':
            this.options.onPresence?.(
              event.payload as PresencePayload,
            )
            break
          
          case 'online_list':
            this.options.onOnlineList?.(
              event.payload as OnlineListPayload,
            )
            break

          case 'pong':
            this.options.onPong?.(
              event.payload as { time: number },
            )
            break

          case 'token_expiring':
            void this.handleTokenExpiring(socket)
            break
        }

        this.options.onMessage?.(event)
      } catch (error) {
        console.error('Ошибка обработки WebSocket-события:', error)
      }
    }

    socket.onerror = () => {
      if (this.socket !== socket) return

      this.options.onError?.()
    }

    socket.onclose = (event) => {
      if (this.socket !== socket) return

      this.stopPing()
      this.socket = null
      this.authenticated = false
      this.reauthenticating = false

      this.options.onClose?.(event)

      // Эти коды означают, что автоматическое подключение
      // с теми же данными не должно продолжаться.
      if ([4400, 4401, 4403].includes(event.code)) {
        this.reconnectEnabled = false
        return
      }

      this.scheduleReconnect()
    }
  }

  private scheduleReconnect(): void {
    if (!this.reconnectEnabled || this.reconnectTimer !== null) {
      return
    }

    const delay = Math.min(
      WEBSOCKET_CONFIG.reconnectDelay *
        2 ** this.reconnectAttempts,
      WEBSOCKET_CONFIG.maxReconnectDelay,
    )

    this.reconnectAttempts += 1

    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null

      if (!this.reconnectEnabled) return

      try {
        this.connect()
      } catch (error) {
        this.options.onAuthenticationError?.(error)
        this.reconnectEnabled = false
      }
    }, delay)
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer)
      this.reconnectTimer = null
    }
  }

  private async handleTokenExpiring(
    socket: WebSocket,
  ): Promise<void> {
    if (this.isRefreshing) return

    this.isRefreshing = true

    try {
      const response = await refreshAccessToken()
      const session = getCurrentSession()

      if (!session) {
        throw new Error('Сессия пользователя отсутствует')
      }

      setSession({
        ...session,
        accessToken: response.access_token,
      })

      if (
        this.socket !== socket ||
        socket.readyState !== WebSocket.OPEN
      ) {
        return
      }

      this.authenticated = false
      this.reauthenticating = true
      this.stopPing()

      socket.send(
        JSON.stringify({
          type: 'reauth',
          id: crypto.randomUUID(),
          payload: {
            token: response.access_token,
          },
        }),
      )
    } catch (error) {
      this.options.onAuthenticationError?.(error)

      if (this.socket === socket) {
        socket.close(1011, 'Token refresh failed')
      }
    } finally {
      this.isRefreshing = false
    }
  }

  send(event: WebSocketEvent): void {
    if (
      !this.socket ||
      this.socket.readyState !== WebSocket.OPEN ||
      !this.authenticated ||
      this.reauthenticating
    ) {
      throw new Error('WebSocket не авторизован')
    }

    this.socket.send(JSON.stringify(event))
  }

  private startPing(): void {
    this.stopPing()

    this.pingTimer = setInterval(() => {
      if (!this.authenticated || !this.isConnected()) return

      this.send({
        type: 'ping',
        id: crypto.randomUUID(),
        payload: {},
      })
    }, WEBSOCKET_CONFIG.pingInterval)
  }

  private stopPing(): void {
    if (this.pingTimer !== null) {
      clearInterval(this.pingTimer)
      this.pingTimer = null
    }
  }

  close(): void {
    this.reconnectEnabled = false
    this.clearReconnectTimer()
    this.stopPing()

    const socket = this.socket
    this.socket = null
    this.authenticated = false
    this.reauthenticating = false

    if (socket) {
      socket.close(1000, 'Client disconnected')
    }
  }

  isConnected(): boolean {
    return this.socket?.readyState === WebSocket.OPEN
  }

  isAuthenticated(): boolean {
    return this.authenticated
  }
}
