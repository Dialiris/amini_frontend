
import { getAccessToken, getCurrentSession } from '../../auth/model/session'
import { getUserDeviceKeys } from './user-keys'
import {
  validateChatEncryptionKeys,
  type ChatEncryptionKeys,
} from './get-chat-encryption-keys'

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

export interface DirectChatEncryptionContext {
  chatId: string
  encryptionKeys: ChatEncryptionKeys
}

async function createDirectChatId(
  firstUserId: string,
  secondUserId: string,
): Promise<string> {
  const sortedIds = [firstUserId, secondUserId].sort()
  const source = new TextEncoder().encode(
    `${sortedIds[0]}:${sortedIds[1]}`,
  )

  const hash = await crypto.subtle.digest('SHA-256', source)

  return Array.from(
    new Uint8Array(hash),
    (byte) => byte.toString(16).padStart(2, '0'),
  ).join('')
}

export async function getDirectChatEncryptionKeys(
  recipientUserId: string,
): Promise<DirectChatEncryptionContext> {
  const session = getCurrentSession()
  const accessToken = getAccessToken()
  const senderUserId = session?.user?.id

  if (!accessToken || !senderUserId || !session?.deviceId) {
    throw new Error('Не удалось определить текущую сессию')
  }

  if (
    !UUID_PATTERN.test(senderUserId) ||
    !UUID_PATTERN.test(recipientUserId) ||
    senderUserId === recipientUserId
  ) {
    throw new Error('Некорректный идентификатор собеседника')
  }

  const chatId = await createDirectChatId(
    senderUserId,
    recipientUserId,
  )

  const [senderDevices, recipientDevices] = await Promise.all([
    getUserDeviceKeys(accessToken, senderUserId),
    getUserDeviceKeys(accessToken, recipientUserId),
  ])

  const encryptionKeys: ChatEncryptionKeys = {
    chatId,
    members: [
      {
        userId: senderUserId,
        devices: senderDevices,
      },
      {
        userId: recipientUserId,
        devices: recipientDevices,
      },
    ],
  }

  validateChatEncryptionKeys(encryptionKeys)

  if (
    !senderDevices.some(
      (device) => device.device_id === session.deviceId,
    )
  ) {
    throw new Error(
      'У текущего устройства не опубликован ключ шифрования',
    )
  }

  return {
    chatId,
    encryptionKeys,
  }
}
