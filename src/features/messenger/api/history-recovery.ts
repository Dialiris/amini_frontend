
import { API_ENDPOINTS } from '../../../services/api/endpoints'
import { apiClient } from '../../../services/api/http-client'

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

const BASE64_PATTERN =
  /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/

export interface HistoryRecoveryItem {
  message_id: string
  seq: number
  chat_id: string
  sender_device_id: string
  client_msg_id: string
  type: 'text' | 'file'
  data: string
  iv: string
  key: string
}

export interface HistoryRecoveryPage {
  source_device_id: string
  target_device_id: string
  target_fingerprint: string
  items: HistoryRecoveryItem[]
  last_seq: number
  has_more: boolean
}

export interface RecoveredMessageKey {
  message_id: string
  key: string
}

interface RestoreKeysResponse {
  accepted: number
}

function isBase64(value: string): boolean {
  if (!BASE64_PATTERN.test(value)) {
    return false
  }

  try {
    return btoa(atob(value)) === value
  } catch {
    return false
  }
}

function validateRecoveryItem(value: unknown): value is HistoryRecoveryItem {
  if (!value || typeof value !== 'object') {
    return false
  }

  const item = value as Record<string, unknown>

  return (
    typeof item.message_id === 'string' &&
    UUID_PATTERN.test(item.message_id) &&
    typeof item.seq === 'number' &&
    Number.isSafeInteger(item.seq) &&
    item.seq >= 0 &&
    typeof item.chat_id === 'string' &&
    /^(?:[0-9a-f]{64}|[0-9a-f-]{36})$/.test(item.chat_id) &&
    typeof item.sender_device_id === 'string' &&
    UUID_PATTERN.test(item.sender_device_id) &&
    typeof item.client_msg_id === 'string' &&
    UUID_PATTERN.test(item.client_msg_id) &&
    (item.type === 'text' || item.type === 'file') &&
    typeof item.data === 'string' &&
    isBase64(item.data) &&
    typeof item.iv === 'string' &&
    isBase64(item.iv) &&
    atob(item.iv).length === 12 &&
    typeof item.key === 'string' &&
    isBase64(item.key)
  )
}

export async function getHistoryRecoveryPage(
  accessToken: string,
  sourceDeviceId: string,
  afterSeq: number,
  limit = 100,
): Promise<HistoryRecoveryPage> {
  if (!accessToken) {
    throw new Error('Отсутствует токен авторизации')
  }

  if (!UUID_PATTERN.test(sourceDeviceId)) {
    throw new Error('Некорректный идентификатор исходного устройства')
  }

  if (!Number.isSafeInteger(afterSeq) || afterSeq < 0) {
    throw new Error('Некорректная позиция истории')
  }

  if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
    throw new Error('Размер страницы должен быть от 1 до 100')
  }

  const params = new URLSearchParams({
    source_device_id: sourceDeviceId,
    after_seq: String(afterSeq),
    limit: String(limit),
  })

  const response = await apiClient.get<HistoryRecoveryPage>(
    `${API_ENDPOINTS.historyRecovery}?${params.toString()}`,
    { accessToken },
  )

  if (
    !response ||
    response.source_device_id !== sourceDeviceId ||
    typeof response.target_device_id !== 'string' ||
    !UUID_PATTERN.test(response.target_device_id) ||
    typeof response.target_fingerprint !== 'string' ||
    !/^[0-9a-f]{64}$/.test(response.target_fingerprint) ||
    !Array.isArray(response.items) ||
    !Number.isSafeInteger(response.last_seq) ||
    response.last_seq < afterSeq ||
    typeof response.has_more !== 'boolean'
  ) {
    throw new Error('Сервер вернул некорректную страницу восстановления')
  }

  let previousSeq = afterSeq

  for (const item of response.items) {
    if (!validateRecoveryItem(item) || item.seq <= previousSeq) {
      throw new Error('Сервер вернул некорректное сообщение восстановления')
    }

    previousSeq = item.seq
  }

  if (response.items.length > limit) {
    throw new Error('Сервер вернул слишком много сообщений')
  }

  if (
    response.items.length > 0 &&
    response.last_seq !== response.items[response.items.length - 1].seq
  ) {
    throw new Error('Некорректная позиция последнего сообщения')
  }

  if (response.items.length === 0 && response.last_seq !== afterSeq) {
    throw new Error('Некорректная пустая страница восстановления')
  }

  return response
}

export async function postHistoryRecoveryKeys(
  accessToken: string,
  sourceDeviceId: string,
  targetFingerprint: string,
  keys: RecoveredMessageKey[],
): Promise<void> {
  if (!accessToken) {
    throw new Error('Отсутствует токен авторизации')
  }

  if (!UUID_PATTERN.test(sourceDeviceId)) {
    throw new Error('Некорректный идентификатор исходного устройства')
  }

  if (!/^[0-9a-f]{64}$/.test(targetFingerprint)) {
    throw new Error('Некорректный отпечаток ключа текущего устройства')
  }

  if (!Array.isArray(keys) || keys.length < 1 || keys.length > 100) {
    throw new Error('Пакет должен содержать от 1 до 100 ключей')
  }

  const seen = new Set<string>()

  for (const item of keys) {
    if (
      !item ||
      !UUID_PATTERN.test(item.message_id) ||
      !isBase64(item.key)
    ) {
      throw new Error('Некорректный ключ сообщения для восстановления')
    }

    const envelopeLength = atob(item.key).length

    if (envelopeLength !== 256 && envelopeLength !== 384) {
      throw new Error('Некорректная длина RSA-конверта')
    }

    if (seen.has(item.message_id)) {
      throw new Error('В пакете обнаружены повторяющиеся сообщения')
    }

    seen.add(item.message_id)
  }

  const response = await apiClient.post<RestoreKeysResponse>(
    API_ENDPOINTS.historyRecovery,
    {
      source_device_id: sourceDeviceId,
      target_fingerprint: targetFingerprint,
      keys,
    },
    { accessToken },
  )

  if (
    !response ||
    !Number.isInteger(response.accepted) ||
    response.accepted !== keys.length
  ) {
    throw new Error('Сервер подтвердил не все ключи восстановления')
  }
}
