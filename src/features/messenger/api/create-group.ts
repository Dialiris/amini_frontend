import { getAccessToken } from '../../auth/model/session'
import { API_ENDPOINTS } from '../../../services/api/endpoints'
import { apiClient } from '../../../services/api/http-client'

export interface CreateGroupRequest {
  name: string
  member_ids: string[]
}

export interface CreateGroupResponse {
  chat_id: string
}

export async function createGroup(
  payload: CreateGroupRequest,
): Promise<CreateGroupResponse> {
  const accessToken = getAccessToken()

  if (!accessToken) {
    throw new Error('Отсутствует токен авторизации')
  }

  return apiClient.post<CreateGroupResponse>(
    API_ENDPOINTS.groups.create,
    {
      name: payload.name.trim(),
      member_ids: payload.member_ids,
    },
    { accessToken },
  )
}
