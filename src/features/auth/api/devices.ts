
import { getAccessToken } from '../model/session'
import type { Device, DevicesResponse } from '../types/device'
import { API_ENDPOINTS } from '../../../services/api/endpoints'
import { apiClient } from '../../../services/api/http-client'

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

export async function renameDevice(
  deviceId: string,
  name: string,
): Promise<Device> {
  const accessToken = getRequiredAccessToken()
  const normalizedName = name.trim()

  if (!normalizedName || Array.from(normalizedName).length > 128) {
    throw new Error('Название должно содержать от 1 до 128 символов')
  }

  return apiClient.patch<Device>(
    API_ENDPOINTS.devices.detail(deviceId),
    { name: normalizedName },
    { accessToken },
  )
}

export async function revokeDevice(deviceId: string): Promise<void> {
  const accessToken = getRequiredAccessToken()

  await apiClient.delete<void>(
    API_ENDPOINTS.devices.detail(deviceId),
    { accessToken },
  )
}
