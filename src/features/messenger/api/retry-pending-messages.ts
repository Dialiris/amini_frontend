
import { getCurrentSession } from '../../auth/model/session'
import { getActiveWebSocketClient } from '../../../services/websocket/websocket-instance'
import {
  getPendingMessages,
  replacePendingMessage,
} from './message-storage'

import type { MessageRecord } from '../types/message'
import type { MessageSavedPayload } from './send-message'

let retryInProgress = false

export async function retryPendingMessages(): Promise<void> {
  if (retryInProgress) return

  const session = getCurrentSession()

  if (!session?.user?.id || !session.deviceId) return

  const client = getActiveWebSocketClient()

  if (!client.isAuthenticated()) return

  retryInProgress = true

  try {
    const pendingMessages = await getPendingMessages(
      session.user.id,
      session.deviceId,
    )

    for (const pending of pendingMessages) {
      if (!client.isAuthenticated()) break
      if (!pending.outgoingPayload) continue

      try {
        const response = await client.sendAndWait<MessageSavedPayload>(
          {
            type: 'message',
            payload: pending.outgoingPayload,
          },
          'message_saved',
        )

        const result = response.payload

        if (
          !result ||
          result.client_msg_id !== pending.client_msg_id ||
          typeof result.message_id !== 'string' ||
          typeof result.chat_id !== 'string' ||
          typeof result.seq !== 'number' ||
          typeof result.created_at !== 'number'
        ) {
          throw new Error('Некорректное подтверждение повторной отправки')
        }

        const payload = pending.outgoingPayload
        const ownKey = payload.keys.find(
          (item) => item.device_id === session.deviceId,
        )

        const confirmedMessage: MessageRecord = {
          id: result.message_id,
          chat_id: result.chat_id,
          sender_id: session.user.id,
          sender_device_id: session.deviceId,
          client_msg_id: result.client_msg_id,
          seq: result.seq,
          type: payload.type,
          data: payload.data,
          iv: payload.iv,
          key: ownKey?.key,
          mentions: payload.mentions,
          created_at: result.created_at,
          available: true,
          status: result.status,
          decryptedText: pending.decryptedText,
          decryptionStatus: 'decrypted',
        }

        await replacePendingMessage(
          pending,
          confirmedMessage,
          session.user.id,
          session.deviceId,
        )
      } catch (error) {
        // Сохраняем очередь. Следующее подключение попробует снова.
        console.warn(
          'Не удалось повторно отправить сообщение:',
          pending.client_msg_id,
          error,
        )
      }
    }
  } finally {
    retryInProgress = false
  }
}
