import { getAccessToken } from '../model/session'
import { API_ENDPOINTS } from '../../../services/api/endpoints'
import { apiClient } from '../../../services/api/http-client'

import type { DevicesResponse } from '../types/device'

function getRequiredAccessToken(): string {
  const accessToken = getAccessToken()

  if (!accessToken) {
    throw new Error('Отсутствует токен авторизации')
  }

  return accessToken
}

export async function getDevices(): Promise<DevicesResponse> {
  const accessToken = getRequiredAccessToken()

  return apiClient.get<DevicesResponse>(
    API_ENDPOINTS.devices.list,
    { accessToken },
  )
}

export async function revokeDevice(
  deviceId: string,
): Promise<void> {
  const accessToken = getRequiredAccessToken()

  await apiClient.delete<void>(
    API_ENDPOINTS.devices.detail(deviceId),
    { accessToken },
  )
}