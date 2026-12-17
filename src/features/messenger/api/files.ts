
import { getAccessToken } from '../../auth/model/session'
import { API_ENDPOINTS } from '../../../services/api/endpoints'
import { API_CONFIG } from '../../../services/api/config'

export interface UploadFileResponse {
  file_id: string
  size: number
}

interface UploadFileParams {
  chatId: string
  declaredType: string
  encryptedBlob: Uint8Array
}

function getRequiredAccessToken(): string {
  const token = getAccessToken()

  if (!token) {
    throw new Error('Отсутствует токен авторизации')
  }

  return token
}

export async function uploadFile({
  chatId,
  declaredType,
  encryptedBlob,
}: UploadFileParams): Promise<UploadFileResponse> {
  if (!chatId || !declaredType || encryptedBlob.length === 0) {
    throw new Error('Недостаточно данных для загрузки файла')
  }

  const formData = new FormData()

  formData.append('chat_id', chatId)
  formData.append('declared_type', declaredType)
  formData.append(
    'file',
    new Blob([Uint8Array.from(encryptedBlob).buffer], {
        type: 'application/octet-stream',
    }),
    'encrypted-blob',
  )

  const response = await fetch(
    `${API_CONFIG.baseUrl}${API_ENDPOINTS.files.upload}`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${getRequiredAccessToken()}`,
      },
      body: formData,
    },
  )

  if (!response.ok) {
    throw new Error(
      `Не удалось загрузить файл (HTTP ${response.status})`,
    )
  }

  const result: unknown = await response.json()

  if (
    typeof result !== 'object' ||
    result === null ||
    !('file_id' in result) ||
    typeof result.file_id !== 'string' ||
    !('size' in result) ||
    typeof result.size !== 'number'
  ) {
    throw new Error('Сервер вернул некорректный ответ при загрузке файла')
  }

  return {
    file_id: result.file_id,
    size: result.size,
  }
}

export async function downloadFile(
  fileId: string,
): Promise<Uint8Array> {
  if (!fileId) {
    throw new Error('Не указан идентификатор файла')
  }

  const response = await fetch(
    `${API_CONFIG.baseUrl}${API_ENDPOINTS.files.download(fileId)}`,
    {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${getRequiredAccessToken()}`,
      },
    },
  )

  if (!response.ok) {
    throw new Error(
      `Не удалось скачать файл (HTTP ${response.status})`,
    )
  }

  return new Uint8Array(await response.arrayBuffer())
}
