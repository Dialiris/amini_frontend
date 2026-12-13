import { getAccessToken } from '../../auth/model/session'
import { API_ENDPOINTS } from '../../../services/api/endpoints'
import { apiClient } from '../../../services/api/http-client'

import type { ChatsResponse } from '../types/chat'

export async function getChats(): Promise<ChatsResponse> {
  const accessToken = getAccessToken()

  if (!accessToken) {
    throw new Error('Отсутствует токен авторизации')
  }

  return apiClient.get<ChatsResponse>(
    API_ENDPOINTS.chats.list,
    { accessToken },
  )
}