
import { getAccessToken } from '../../auth/model/session'
import { getChatDetails } from './get-chat-details'
import { getUserDeviceKeys } from './user-keys'

import type { UserDeviceKey } from './user-keys'

export interface ChatMemberEncryptionKeys {
  userId: string
  devices: UserDeviceKey[]
}

export interface ChatEncryptionKeys {
  chatId: string
  members: ChatMemberEncryptionKeys[]
}

export async function getChatEncryptionKeys(
  chatId: string,
): Promise<ChatEncryptionKeys> {
  if (!chatId) {
    throw new Error('Не указан идентификатор чата')
  }

  const accessToken = getAccessToken()

  if (!accessToken) {
    throw new Error('Отсутствует токен авторизации')
  }

  const chat = await getChatDetails(chatId)

  if (chat.members.length === 0) {
    throw new Error('В чате отсутствуют участники')
  }

  const memberIds = new Set<string>()

  for (const member of chat.members) {
    if (!member.user_id || memberIds.has(member.user_id)) {
      throw new Error(
        'Некорректный или повторяющийся участник чата',
      )
    }

    memberIds.add(member.user_id)
  }

  const members: ChatMemberEncryptionKeys[] = await Promise.all(
    chat.members.map(async (member) => {
      const devices = await getUserDeviceKeys(
        accessToken,
        member.user_id,
      )

      return {
        userId: member.user_id,
        devices,
      }
    }),
  )

  return {
    chatId: chat.id,
    members,
  }
}


export function validateChatEncryptionKeys(
  encryptionKeys: ChatEncryptionKeys,
): void {
  if (!encryptionKeys.chatId || encryptionKeys.members.length === 0) {
    throw new Error('Не удалось получить участников чата')
  }

  const memberIds = new Set<string>()
  const deviceIds = new Set<string>()

  for (const member of encryptionKeys.members) {
    if (!member.userId || memberIds.has(member.userId)) {
      throw new Error(
        'Обнаружен некорректный или повторяющийся участник чата',
      )
    }

    memberIds.add(member.userId)

    if (member.devices.length === 0) {
      throw new Error(
        `У пользователя ${member.userId} нет устройств с опубликованными ключами`,
      )
    }

    for (const device of member.devices) {
      if (device.trustStatus === 'changed') {
        throw new Error(
          `Ключ устройства ${device.device_id} изменился. Отправка заблокирована до подтверждения нового отпечатка.`,
        )
      }

      if (deviceIds.has(device.device_id)) {
        throw new Error(
          `Обнаружен повторяющийся ID устройства: ${device.device_id}`,
        )
      }

      deviceIds.add(device.device_id)
    }
  }
}
