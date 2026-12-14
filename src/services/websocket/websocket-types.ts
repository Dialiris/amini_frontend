
export interface WebSocketEvent<T = unknown> {
  type: string
  id?: string
  payload: T
}

export interface AuthPayload {
  token: string
}

export interface AuthOkPayload {
  user_id: string
  device_id: string
  session_id: string
  last_seq?: number
  online_list?: string[]
}

export interface PresencePayload {
  user_id: string
  online: boolean
}

export interface OnlineListPayload {
  user_ids: string[]
}

export interface TokenExpiringPayload {
  expires_at: number
  expires_in: number
}

export interface PingPayload {
  time: number
}

export interface WebSocketErrorPayload {
  code: string
  message: string
}

export type WebSocketConnectionStatus =
  | 'connecting'
  | 'connected'
  | 'authenticated'
  | 'disconnected'
  | 'error'
