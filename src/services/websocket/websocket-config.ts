
import { API_CONFIG } from '../api/config'
import { API_ENDPOINTS } from '../api/endpoints'

function createWebSocketUrl(): string {
  const url = new URL(API_CONFIG.baseUrl)

  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
  url.pathname = API_ENDPOINTS.websocket
  url.search = ''
  url.hash = ''

  return url.toString()
}

export const WEBSOCKET_CONFIG = {
  url: createWebSocketUrl(),
  reconnectDelay: 1_000,
  maxReconnectDelay: 30_000,
  pingInterval: 25_000,
} as const
