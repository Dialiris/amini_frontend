
import { getAccessToken } from '../../auth/model/session'
import { API_ENDPOINTS } from '../../../services/api/endpoints'
import { apiClient } from '../../../services/api/http-client'

export interface AccountExportUser {
  id: string
  username: string
  status: string
  role: string
  consent_policy_version: string
  consent_at: number | null
  created_at: number
}

export interface AccountExportDevice {
  id: string
  name: string
  pubkey: string
  key_algorithm: string
  fingerprint: string
  created_at: number
  last_seen_at: number | null
  revoked_at: number | null
}

export interface AccountExportChat {
  id: string
  type: string
  title: string | null
  created_at: number
  role: string
  joined_at: number
  left_at: number | null
  visible_from_seq: number
  last_read_seq: number
}

export interface AccountExportMessage {
  id: string
  chat_id: string
  sender_device_id: string
  client_msg_id: string
  seq: number
  type: string
  data: string
  iv: string
  mentions: string[]
  created_at: number
}

export interface AccountExportFile {
  id: string
  chat_id: string
  size: number
  created_at: number
}

export interface AccountExportPushSubscription {
  id: string
  device_id: string
  created_at: number
  updated_at: number
}

export interface AccountExportKeyBackup {
  device_id: string
  encrypted_size: number
  created_at: number
  updated_at: number
}

export interface AccountExport {
  exported_at: number
  user: AccountExportUser
  devices: AccountExportDevice[]
  chats: AccountExportChat[]
  messages_sent: AccountExportMessage[]
  files: AccountExportFile[]
  push_subscriptions: AccountExportPushSubscription[]
  key_backups: AccountExportKeyBackup[]
}

function getToken(): string {
  const token = getAccessToken()

  if (!token) {
    throw new Error('Сессия завершена. Войдите в аккаунт заново.')
  }

  return token
}

function validateAccountExport(data: AccountExport): void {
  if (
    !data ||
    typeof data !== 'object' ||
    !Number.isSafeInteger(data.exported_at) ||
    !data.user ||
    typeof data.user.id !== 'string' ||
    typeof data.user.username !== 'string' ||
    !Array.isArray(data.devices) ||
    !Array.isArray(data.chats) ||
    !Array.isArray(data.messages_sent) ||
    !Array.isArray(data.files) ||
    !Array.isArray(data.push_subscriptions) ||
    !Array.isArray(data.key_backups)
  ) {
    throw new Error('Сервер вернул некорректный экспорт данных аккаунта')
  }
}

export async function exportAccountData(): Promise<AccountExport> {
  const data = await apiClient.get<AccountExport>(
    API_ENDPOINTS.me.export,
    { accessToken: getToken() },
  )

  validateAccountExport(data)

  return data
}

export async function deleteAccount(): Promise<void> {
  await apiClient.delete<void>(
    API_ENDPOINTS.me.delete,
    { accessToken: getToken() },
  )
}
