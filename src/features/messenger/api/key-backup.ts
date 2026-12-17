
import { apiClient } from '../../../services/api/http-client'
import { API_ENDPOINTS } from '../../../services/api/endpoints'

export interface KeyBackup {
  device_id: string
  encrypted_blob: string
  created_at: number
  updated_at: number
}

interface KeyBackupListResponse {
  items: KeyBackup[]
}

export async function getKeyBackups(
  accessToken: string,
): Promise<KeyBackup[]> {
  if (!accessToken) {
    throw new Error('Необходима авторизация')
  }

  const response = await apiClient.get<KeyBackupListResponse>(
    API_ENDPOINTS.keyBackups.list,
    { accessToken },
  )

  if (!response || !Array.isArray(response.items)) {
    throw new Error('Сервер вернул некорректный список резервных копий')
  }

  return response.items
}

export async function uploadDeviceKeyBackup(
  accessToken: string,
  deviceId: string,
  encryptedBlob: string,
): Promise<void> {
  if (!accessToken || !deviceId || !encryptedBlob) {
    throw new Error('Недостаточно данных для загрузки резервной копии')
  }

  const response = await apiClient.put<KeyBackup>(
    API_ENDPOINTS.devices.keyBackup(deviceId),
    { encrypted_blob: encryptedBlob },
    { accessToken },
  )

  if (
    response.device_id !== deviceId ||
    response.encrypted_blob !== encryptedBlob
  ) {
    throw new Error('Сервер вернул некорректную резервную копию')
  }
}

export async function deleteDeviceKeyBackup(
  accessToken: string,
  deviceId: string,
): Promise<void> {
  if (!accessToken || !deviceId) {
    throw new Error('Недостаточно данных для удаления резервной копии')
  }

  await apiClient.delete<void>(
    `/devices/${encodeURIComponent(deviceId)}/key-backup`,
    { accessToken },
  )
}
