
import { getAccessToken } from '../../auth/model/session'
import { API_ENDPOINTS } from '../../../services/api/endpoints'
import { apiClient } from '../../../services/api/http-client'

import type { ChatDetails } from '../types/chat-details'

export async function getChatDetails(
  chatId: string,
): Promise<ChatDetails> {
  const accessToken = getAccessToken()

  if (!accessToken) {
    throw new Error('Отсутствует токен авторизации')
  }

  if (!chatId) {
    throw new Error('Не указан идентификатор чата')
  }

  const response = await apiClient.get<ChatDetails>(
    API_ENDPOINTS.chats.detail(chatId),
    { accessToken },
  )

  if (
    !response ||
    response.id !== chatId ||
    !Array.isArray(response.members)
  ) {
    throw new Error('Некорректный ответ сервера с данными чата')
  }

  const memberIds = new Set<string>()

  for (const member of response.members) {
    if (!member.user_id || !member.role) {
      throw new Error('Сервер вернул некорректные данные участника')
    }

    if (memberIds.has(member.user_id)) {
      throw new Error('Сервер вернул повторяющегося участника чата')
    }

    memberIds.add(member.user_id)
  }

  return response
}
