
import { getCurrentSession } from '../../auth/model/session'
import { getActiveWebSocketClient } from '../../../services/websocket/websocket-instance'
import { decryptIncomingMessage } from './decrypt-incoming-message'
import { saveMessage } from './message-storage'
import type { EncryptedMessage, MessageRecord } from '../types/message'

function isEncryptedMessage(value: unknown): value is EncryptedMessage {
  if (!value || typeof value !== 'object') return false

  const message = value as Record<string, unknown>

  return (
    typeof message.id === 'string' &&
    typeof message.chat_id === 'string' &&
    typeof message.sender_id === 'string' &&
    typeof message.sender_device_id === 'string' &&
    typeof message.client_msg_id === 'string' &&
    typeof message.seq === 'number' &&
    (message.type === 'text' || message.type === 'file') &&
    typeof message.created_at === 'number' &&
    Array.isArray(message.mentions)
  )
}

function acknowledgeIncomingMessage(messageId: string): void {
  try {
    const client = getActiveWebSocketClient()

    if (!client.isAuthenticated()) return

    client.send({
      type: 'ack',
      id: crypto.randomUUID(),
      payload: {
        message_id: messageId,
      },
    })
  } catch (error) {
    console.error('Не удалось подтвердить доставку сообщения:', error)
  }
}

export async function processIncomingMessage(
  payload: unknown,
  options: { notify?: boolean } = {},
): Promise<void> {
  if (!isEncryptedMessage(payload)) {
    throw new Error('Сервер прислал сообщение некорректного формата')
  }

  const session = getCurrentSession()

  if (!session?.user?.id || !session.deviceId) {
    throw new Error('Не удалось определить текущего пользователя или устройство')
  }

  const record: MessageRecord = {
    ...payload,
    decryptionStatus: 'pending',
  }

  const result = await decryptIncomingMessage(payload)

if (result.status === 'decrypted') {
  if ('text' in result) {
    record.decryptedText = result.text
  } else {
    record.decryptedFile = result.file
  }

  record.decryptionStatus = 'decrypted'
} else if (result.status === 'unavailable') {
    record.decryptionStatus = 'unavailable'
  } else {
    record.decryptionStatus = 'unsupported'
  }

  await saveMessage(
    record,
    session.user.id,
    session.deviceId,
    options.notify ?? true,
  )

  if (payload.sender_id !== session.user.id) {
    acknowledgeIncomingMessage(payload.id)
  }
}
