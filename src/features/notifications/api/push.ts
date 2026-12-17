
import { getAccessToken } from '../../auth/model/session'
import { API_ENDPOINTS } from '../../../services/api/endpoints'
import { apiClient } from '../../../services/api/http-client'

export interface PushConfigResponse {
  enabled: boolean
  vapid_public_key: string | null
}

export interface PushSubscriptionPayload {
  endpoint: string
  keys: {
    p256dh: string
    auth: string
  }
}

function getToken(): string {
  const token = getAccessToken()

  if (!token) {
    throw new Error('Отсутствует токен авторизации')
  }

  return token
}

export async function getPushConfig(): Promise<PushConfigResponse> {
  const response = await apiClient.get<PushConfigResponse>(
    API_ENDPOINTS.push.config,
    { accessToken: getToken() },
  )

  if (
    !response ||
    typeof response.enabled !== 'boolean' ||
    !(
      response.vapid_public_key === null ||
      typeof response.vapid_public_key === 'string'
    )
  ) {
    throw new Error('Сервер вернул некорректную конфигурацию Web Push')
  }

  return response
}

export async function subscribePush(
  subscription: PushSubscriptionPayload,
): Promise<void> {
  await apiClient.post<{ subscribed: boolean }>(
    API_ENDPOINTS.push.subscribe,
    subscription,
    { accessToken: getToken() },
  )
}

export async function unsubscribePush(): Promise<void> {
  await apiClient.delete<void>(
    API_ENDPOINTS.push.unsubscribe,
    { accessToken: getToken() },
  )
}
