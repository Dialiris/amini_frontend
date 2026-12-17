
import { getAccessToken } from '../../auth/model/session'
import { API_ENDPOINTS } from '../../../services/api/endpoints'
import { apiClient } from '../../../services/api/http-client'

export type GroupMemberRole = 'member' | 'admin'

interface AddGroupMemberParams {
  chatId: string
  userId: string
  role?: GroupMemberRole
}

export async function addGroupMember({
  chatId,
  userId,
  role = 'member',
}: AddGroupMemberParams): Promise<void> {
  const accessToken = getAccessToken()

  if (!accessToken) {
    throw new Error('Отсутствует токен авторизации')
  }

  if (!chatId || !userId) {
    throw new Error('Не указан чат или пользователь')
  }

  await apiClient.post<void>(
    API_ENDPOINTS.groups.members(chatId),
    { user_id: userId, role },
    { accessToken },
  )
}
