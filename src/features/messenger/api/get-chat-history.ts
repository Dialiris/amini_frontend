
import { getAccessToken } from '../../auth/model/session'
import { API_ENDPOINTS } from '../../../services/api/endpoints'
import { apiClient } from '../../../services/api/http-client'

import type { EncryptedMessage } from '../types/message'

export interface ChatHistoryResponse {
  items: EncryptedMessage[]
  next_cursor: string
}

interface GetChatHistoryOptions {
  chatId: string
  before?: string
  limit?: number
}

export async function getChatHistory({
  chatId,
  before,
  limit = 50,
}: GetChatHistoryOptions): Promise<ChatHistoryResponse> {
  const accessToken = getAccessToken()

  if (!accessToken) {
    throw new Error('Отсутствует токен авторизации')
  }

  if (!chatId) {
    throw new Error('Не указан идентификатор чата')
  }

  if (!Number.isInteger(limit) || limit < 1 || limit > 200) {
    throw new Error('Некорректный размер страницы истории')
  }

  const params = new URLSearchParams({
    chat_id: chatId,
    limit: String(limit),
  })

  if (before) {
    params.set('before', before)
  }

  const response = await apiClient.get<ChatHistoryResponse>(
    `${API_ENDPOINTS.history}?${params.toString()}`,
    { accessToken },
  )

  if (
    !response ||
    !Array.isArray(response.items) ||
    typeof response.next_cursor !== 'string'
  ) {
    throw new Error('Сервер вернул некорректную историю сообщений')
  }

  return response
}
