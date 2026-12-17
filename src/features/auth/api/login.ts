
import { apiClient } from '../../../services/api/http-client'
import { API_ENDPOINTS } from '../../../services/api/endpoints'

import { getRememberedDeviceId } from '../model/session'
import type { LoginRequest, LoginResponse } from '../types/login'

export async function loginUser(
  username: string,
  password: string,
  useNewDevice = false,
): Promise<LoginResponse> {
  const normalizedUsername = username.trim()
  const rememberedDeviceId = useNewDevice
    ? null
    : getRememberedDeviceId(normalizedUsername)

  const request: LoginRequest = {
    username: normalizedUsername,
    password,
    device: rememberedDeviceId
      ? { device_id: rememberedDeviceId }
      : { name: 'Web browser' },
  }

  return apiClient.post<LoginResponse>(
    API_ENDPOINTS.auth.login,
    request,
    {
      credentials: 'include',
    },
  )
}
