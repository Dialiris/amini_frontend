
import { WebSocketClient } from './websocket-client'

let activeClient: WebSocketClient | null = null

export function setActiveWebSocketClient(
  client: WebSocketClient | null,
): void {
  activeClient = client
}

export function getActiveWebSocketClient(): WebSocketClient {
  if (!activeClient) {
    throw new Error('WebSocket-соединение ещё не создано')
  }

  return activeClient
}
