
import { getAccessToken } from '../../auth/model/session'
import { API_ENDPOINTS } from '../../../services/api/endpoints'
import { apiClient } from '../../../services/api/http-client'

interface UpdateChatNotificationsParams {
  chatId: string
  muted: boolean
}

export async function updateChatNotifications({
  chatId,
  muted,
}: UpdateChatNotificationsParams): Promise<void> {
  const accessToken = getAccessToken()

  if (!accessToken) {
    throw new Error('Отсутствует токен авторизации')
  }

  await apiClient.patch<void>(
    API_ENDPOINTS.chats.notifications(chatId),
    { muted },
    { accessToken },
  )
}
