
import { getAccessToken } from '../../auth/model/session'
import { API_ENDPOINTS } from '../../../services/api/endpoints'
import { apiClient } from '../../../services/api/http-client'

interface RemoveGroupMemberParams {
  chatId: string
  userId: string
}

export async function removeGroupMember({
  chatId,
  userId,
}: RemoveGroupMemberParams): Promise<void> {
  const accessToken = getAccessToken()

  if (!accessToken) {
    throw new Error('Отсутствует токен авторизации')
  }

  if (!chatId || !userId) {
    throw new Error('Не указан чат или пользователь')
  }

  await apiClient.delete<void>(
    API_ENDPOINTS.groups.member(chatId, userId),
    { accessToken },
  )
}
