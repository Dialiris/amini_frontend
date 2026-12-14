export interface Device {
  device_id: string
  user_id: string
  name: string
  pubkey: string | null
  fingerprint: string | null
  created_at: number
  last_seen_at: number | null
  revoked_at: number | null
  current: boolean
}

export interface DevicesResponse {
  items: Device[]
}