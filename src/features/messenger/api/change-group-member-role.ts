
import { getAccessToken } from '../../auth/model/session'
import { API_ENDPOINTS } from '../../../services/api/endpoints'
import { apiClient } from '../../../services/api/http-client'

import type { GroupMemberRole } from './add-group-member'

interface ChangeGroupMemberRoleParams {
  chatId: string
  userId: string
  role: GroupMemberRole
}

export async function changeGroupMemberRole({
  chatId,
  userId,
  role,
}: ChangeGroupMemberRoleParams): Promise<void> {
  const accessToken = getAccessToken()

  if (!accessToken) {
    throw new Error('Отсутствует токен авторизации')
  }

  if (!chatId || !userId) {
    throw new Error('Не указан чат или пользователь')
  }

  await apiClient.patch<void>(
    API_ENDPOINTS.groups.member(chatId, userId),
    { role },
    { accessToken },
  )
}
