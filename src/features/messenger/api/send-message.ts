
import { getCurrentSession } from '../../auth/model/session'
import { getActiveWebSocketClient } from '../../../services/websocket/websocket-instance'
import { getChatEncryptionKeys } from './get-chat-encryption-keys'
import { getDirectChatEncryptionKeys } from './get-direct-chat-encryption-keys'
import { encryptMessage } from './encrypt-message'
import {
  replacePendingMessage,
  savePendingMessage,
} from './message-storage'

import type { MessageRecord } from '../types/message'
import type { EncryptedMessagePayload } from './encrypt-message'

export interface SendMessageParams {
  text: string
  chatId?: string
  recipientUserId?: string
  mentions?: string[]
}

export interface MessageSavedPayload {
  client_msg_id: string
  message_id: string
  chat_id: string
  seq: number
  created_at: number
  status: 'sent' | 'delivered' | 'read'
  duplicate: boolean
}

export interface QueuedMessageResult {
  queued: true
  client_msg_id: string
}

function createMessageRecord(
  payload: EncryptedMessagePayload,
  result: MessageSavedPayload,
  userId: string,
  deviceId: string,
): MessageRecord {
  const ownKey = payload.keys.find(
    (item) => item.device_id === deviceId,
  )

  return {
    id: result.message_id,
    chat_id: result.chat_id,
    sender_id: userId,
    sender_device_id: deviceId,
    client_msg_id: result.client_msg_id,
    seq: result.seq,
    type: 'text',
    data: payload.data,
    iv: payload.iv,
    key: ownKey?.key,
    mentions: payload.mentions,
    created_at: result.created_at,
    available: true,
    status: result.status,
    decryptedText: '',
    decryptionStatus: 'decrypted',
  }
}

function validateSavedResponse(
  value: MessageSavedPayload,
  clientMsgId: string,
): void {
  if (
    !value ||
    value.client_msg_id !== clientMsgId ||
    typeof value.message_id !== 'string' ||
    typeof value.chat_id !== 'string' ||
    typeof value.seq !== 'number' ||
    typeof value.created_at !== 'number' ||
    !['sent', 'delivered', 'read'].includes(value.status)
  ) {
    throw new Error('Сервер вернул некорректное подтверждение сообщения')
  }
}

export async function sendMessage({
  text,
  chatId,
  recipientUserId,
  mentions = [],
}: SendMessageParams): Promise<MessageSavedPayload | QueuedMessageResult> {
  if (Boolean(chatId) === Boolean(recipientUserId)) {
    throw new Error('Укажите либо chatId, либо recipientUserId')
  }

  const session = getCurrentSession()

  if (!session?.user?.id || !session.deviceId) {
    throw new Error('Не удалось определить пользователя или устройство')
  }

  let actualChatId: string
  let encryptionKeys

  if (recipientUserId) {
    const context = await getDirectChatEncryptionKeys(recipientUserId)
    actualChatId = context.chatId
    encryptionKeys = context.encryptionKeys
  } else {
    const context = await getChatEncryptionKeys(chatId!)
    actualChatId = context.chatId
    encryptionKeys = context
  }

  const encryptedPayload = await encryptMessage({
    text,
    aadChatId: actualChatId,
    senderDeviceId: session.deviceId,
    encryptionKeys,
    mentions,
    ...(chatId
      ? { chatId: actualChatId }
      : { recipientUserId }),
  })

  const ownKey = encryptedPayload.keys.find(
    (item) => item.device_id === session.deviceId,
  )

  const pendingId = `pending:${encryptedPayload.client_msg_id}`

  const pendingMessage: MessageRecord = {
    id: pendingId,
    chat_id: actualChatId,
    sender_id: session.user.id,
    sender_device_id: session.deviceId,
    client_msg_id: encryptedPayload.client_msg_id,
    seq: Number.MAX_SAFE_INTEGER,
    type: 'text',
    data: encryptedPayload.data,
    iv: encryptedPayload.iv,
    key: ownKey?.key,
    mentions: encryptedPayload.mentions,
    created_at: Date.now(),
    available: true,
    decryptedText: text,
    decryptionStatus: 'decrypted',
  }

  // Сначала сохраняем зашифрованное сообщение локально.
  await savePendingMessage(
    pendingMessage,
    session.user.id,
    session.deviceId,
    encryptedPayload,
  )

  try {
    const client = getActiveWebSocketClient()

    if (!client.isAuthenticated()) {
      return {
        queued: true,
        client_msg_id: encryptedPayload.client_msg_id,
      }
    }

    const response = await client.sendAndWait<MessageSavedPayload>(
      {
        type: 'message',
        payload: encryptedPayload,
      },
      'message_saved',
    )

    const result = response.payload
    validateSavedResponse(result, encryptedPayload.client_msg_id)

    const confirmedMessage = createMessageRecord(
      encryptedPayload,
      result,
      session.user.id,
      session.deviceId,
    )

    confirmedMessage.decryptedText = text

    await replacePendingMessage(
      {
        ...pendingMessage,
        key: `${session.user.id}:${session.deviceId}:${pendingId}`,
        userId: session.user.id,
        deviceId: session.deviceId,
        localSendStatus: 'pending',
        outgoingPayload: encryptedPayload,
      },
      confirmedMessage,
      session.user.id,
      session.deviceId,
    )

    return result
  } catch {
    // Не удаляем сообщение: повторная отправка использует тот же payload
    // и тот же client_msg_id, поэтому backend сможет распознать дубликат.
    return {
      queued: true,
      client_msg_id: encryptedPayload.client_msg_id,
    }
  }
}
