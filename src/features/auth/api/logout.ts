
import { apiClient } from '../../../services/api/http-client'
import { API_ENDPOINTS } from '../../../services/api/endpoints'

export async function logoutUser(accessToken: string): Promise<void> {
  await apiClient.post<void>(
    API_ENDPOINTS.auth.logout,
    undefined,
    {
      accessToken,
      credentials: 'include',
    },
  )
}
