import { apiClient } from '../../../services/api/http-client'
import { API_ENDPOINTS } from '../../../services/api/endpoints'

interface KeyBackupResponse {
  device_id: string
  encrypted_blob: string
  created_at: number
  updated_at: number
}

export async function uploadDeviceKeyBackup(
  accessToken: string,
  deviceId: string,
  encryptedBlob: string,
): Promise<void> {
  if (!accessToken || !deviceId || !encryptedBlob) {
    throw new Error('Недостаточно данных для загрузки резервной копии')
  }

  const response = await apiClient.put<KeyBackupResponse>(
    API_ENDPOINTS.devices.keyBackup(deviceId),
    {
      encrypted_blob: encryptedBlob,
    },
    {
      accessToken,
    },
  )

  if (
    response.device_id !== deviceId ||
    response.encrypted_blob !== encryptedBlob
  ) {
    throw new Error('Сервер вернул некорректную резервную копию')
  }
}