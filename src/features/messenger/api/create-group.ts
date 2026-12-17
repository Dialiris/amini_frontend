
import { getAccessToken } from '../../auth/model/session'
import { API_ENDPOINTS } from '../../../services/api/endpoints'
import { apiClient } from '../../../services/api/http-client'

interface CreateGroupRequest {
  name: string
  member_ids: string[]
}

interface CreateGroupResponse {
  chat_id: string
}

export async function createGroup(
  name: string,
  memberIds: string[],
): Promise<CreateGroupResponse> {
  const accessToken = getAccessToken()

  if (!accessToken) {
    throw new Error('Отсутствует токен авторизации')
  }

  return apiClient.post<CreateGroupResponse>(
    API_ENDPOINTS.groups.create,
    {
      name: name.trim(),
      member_ids: memberIds,
    } satisfies CreateGroupRequest,
    { accessToken },
  )
}
