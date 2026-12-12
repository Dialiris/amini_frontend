
import { apiClient } from '../../../services/api/http-client'
import { API_ENDPOINTS } from '../../../services/api/endpoints'

export interface RefreshResponse {
  access_token: string
  token_type: 'Bearer'
  expires_in: number
}

let refreshPromise: Promise<RefreshResponse> | null = null

export function refreshAccessToken(): Promise<RefreshResponse> {
  if (!refreshPromise) {
    refreshPromise = apiClient
      .post<RefreshResponse>(
        API_ENDPOINTS.auth.refresh,
        undefined,
        {
          credentials: 'include',
        },
      )
      .finally(() => {
        refreshPromise = null
      })
  }

  return refreshPromise
}
