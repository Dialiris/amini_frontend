import { getAccessToken } from '../../auth/model/session'
import { API_ENDPOINTS } from '../../../services/api/endpoints'
import { apiClient } from '../../../services/api/http-client'

import type {
  UsersQuery,
  UsersResponse,
} from '../types/user'

export async function getUsers(
  query: UsersQuery = {},
): Promise<UsersResponse> {
  const accessToken = getAccessToken()

  if (!accessToken) {
    throw new Error('Отсутствует токен авторизации')
  }

  const params = new URLSearchParams()

  if (query.q?.trim()) {
    params.set('q', query.q.trim())
  }

  params.set('limit', String(query.limit ?? 50))

  if (query.cursor) {
    params.set('cursor', query.cursor)
  }

  const queryString = params.toString()
  const path = queryString
    ? `${API_ENDPOINTS.users.list}?${queryString}`
    : API_ENDPOINTS.users.list

  return apiClient.get<UsersResponse>(path, { accessToken })
}