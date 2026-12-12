
import { apiClient } from '../../../services/api/http-client'
import { API_ENDPOINTS } from '../../../services/api/endpoints'

import type { LoginRequest, LoginResponse } from '../types/login'

export async function loginUser(
  username: string,
  password: string,
): Promise<LoginResponse> {
  const request: LoginRequest = {
    username: username.trim(),
    password,
    device: {
      name: 'Web browser',
    },
  }

  return apiClient.post<LoginResponse>(
    API_ENDPOINTS.auth.login,
    request,
    {
      credentials: 'include',
    },
  )
}
