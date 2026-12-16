
import { openDatabase } from '../../../services/storage/indexed-db'
import type { MessageRecord } from '../types/message'
import type { EncryptedMessagePayload } from './encrypt-message'

export type LocalSendStatus = 'pending' | 'failed'

export interface StoredMessage extends MessageRecord {
  key: string
  userId: string
  deviceId: string
  localSendStatus?: LocalSendStatus
  outgoingPayload?: EncryptedMessagePayload
}

function createMessageKey(
  userId: string,
  deviceId: string,
  messageId: string,
): string {
  return `${userId}:${deviceId}:${messageId}`
}

export async function saveMessage(
  message: MessageRecord,
  userId: string,
  deviceId: string,
  notify = true,
): Promise<void> {
  if (!userId || !deviceId || !message.id) {
    throw new Error('Недостаточно данных для сохранения сообщения')
  }

  const database = await openDatabase()

  return new Promise((resolve, reject) => {
    const transaction = database.transaction('messages', 'readwrite')
    const store = transaction.objectStore('messages')
    const key = createMessageKey(userId, deviceId, message.id)
    const request = store.get(key)

    request.onsuccess = () => {
      const existing = request.result as StoredMessage | undefined

      const record: StoredMessage = {
        ...existing,
        ...message,
        key,
        userId,
        deviceId,
        decryptedText: message.decryptedText ?? existing?.decryptedText,
        decryptionStatus:
          message.decryptionStatus === 'pending' &&
          existing?.decryptionStatus === 'decrypted'
            ? 'decrypted'
            : message.decryptionStatus,
        localSendStatus:
          existing?.localSendStatus ?? undefined,
        outgoingPayload:
          existing?.outgoingPayload,
      }

      store.put(record)
    }

    request.onerror = () => reject(
      request.error ?? new Error('Не удалось прочитать сообщение'),
    )

    transaction.oncomplete = () => {
      if (notify) {
        window.dispatchEvent(new CustomEvent('amini:message-stored', {
          detail: { userId, deviceId, chatId: message.chat_id },
        }))
      }
      resolve()
    }

    transaction.onerror = () => reject(
      transaction.error ?? new Error('Не удалось сохранить сообщение'),
    )
    transaction.onabort = () => reject(
      transaction.error ?? new Error('Сохранение сообщения отменено'),
    )
  })
}

export async function savePendingMessage(
  message: MessageRecord,
  userId: string,
  deviceId: string,
  outgoingPayload: EncryptedMessagePayload,
): Promise<void> {
  if (!message.id || !outgoingPayload.client_msg_id) {
    throw new Error('Некорректные данные отложенного сообщения')
  }

  const database = await openDatabase()
  const key = createMessageKey(userId, deviceId, message.id)

  return new Promise((resolve, reject) => {
    const transaction = database.transaction('messages', 'readwrite')
    const store = transaction.objectStore('messages')

    store.put({
      ...message,
      key,
      userId,
      deviceId,
      localSendStatus: 'pending',
      outgoingPayload,
    } satisfies StoredMessage)

    transaction.oncomplete = () => {
      window.dispatchEvent(new CustomEvent('amini:message-stored', {
        detail: { userId, deviceId, chatId: message.chat_id },
      }))
      resolve()
    }

    transaction.onerror = () => reject(
      transaction.error ?? new Error('Не удалось поставить сообщение в очередь'),
    )
    transaction.onabort = () => reject(
      transaction.error ?? new Error('Постановка сообщения в очередь отменена'),
    )
  })
}

export async function getPendingMessages(
  userId: string,
  deviceId: string,
): Promise<StoredMessage[]> {
  const database = await openDatabase()

  return new Promise((resolve, reject) => {
    const transaction = database.transaction('messages', 'readonly')
    const request = transaction.objectStore('messages').getAll()

    request.onsuccess = () => {
      const messages = (request.result as StoredMessage[])
        .filter((message) =>
          message.userId === userId &&
          message.deviceId === deviceId &&
          message.localSendStatus === 'pending' &&
          Boolean(message.outgoingPayload),
        )
        .sort((a, b) => a.created_at - b.created_at)

      resolve(messages)
    }

    request.onerror = () => reject(
      request.error ?? new Error('Не удалось загрузить очередь сообщений'),
    )
  })
}

export async function replacePendingMessage(
  pendingMessage: StoredMessage,
  confirmedMessage: MessageRecord,
  userId: string,
  deviceId: string,
): Promise<void> {
  const database = await openDatabase()
  const oldKey = createMessageKey(userId, deviceId, pendingMessage.id)
  const newKey = createMessageKey(userId, deviceId, confirmedMessage.id)

  return new Promise((resolve, reject) => {
    const transaction = database.transaction('messages', 'readwrite')
    const store = transaction.objectStore('messages')

    store.delete(oldKey)
    store.put({
      ...confirmedMessage,
      key: newKey,
      userId,
      deviceId,
    } satisfies StoredMessage)

    transaction.oncomplete = () => {
      window.dispatchEvent(new CustomEvent('amini:message-stored', {
        detail: {
          userId,
          deviceId,
          chatId: confirmedMessage.chat_id,
        },
      }))
      resolve()
    }

    transaction.onerror = () => reject(
      transaction.error ?? new Error('Не удалось подтвердить отправку сообщения'),
    )
    transaction.onabort = () => reject(
      transaction.error ?? new Error('Подтверждение отправки отменено'),
    )
  })
}

export async function getMessages(
  userId: string,
  deviceId: string,
  chatId: string,
): Promise<StoredMessage[]> {
  const database = await openDatabase()

  return new Promise((resolve, reject) => {
    const transaction = database.transaction('messages', 'readonly')
    const request = transaction.objectStore('messages').getAll()

    request.onsuccess = () => {
      const messages = (request.result as StoredMessage[])
        .filter((message) =>
          message.userId === userId &&
          message.deviceId === deviceId &&
          message.chat_id === chatId,
        )
        .sort((a, b) => a.seq - b.seq || a.created_at - b.created_at)

      resolve(messages)
    }

    request.onerror = () => reject(
      request.error ?? new Error('Не удалось загрузить сообщения'),
    )
  })
}

import type { MessageStatus } from '../types/message'

export async function updateMessageStatus(
  userId: string,
  deviceId: string,
  messageId: string,
  status: MessageStatus,
): Promise<void> {
  const database = await openDatabase()
  const key = createMessageKey(userId, deviceId, messageId)

  return new Promise((resolve, reject) => {
    const transaction = database.transaction('messages', 'readwrite')
    const store = transaction.objectStore('messages')
    const request = store.get(key)

    request.onsuccess = () => {
      const message = request.result as StoredMessage | undefined
      if (!message) return

      const priority: Record<MessageStatus, number> = {
        sent: 1,
        delivered: 2,
        read: 3,
      }

      if (priority[status] <= priority[message.status ?? 'sent']) {
        return
      }

      store.put({ ...message, status })
    }

    request.onerror = () => reject(
      request.error ?? new Error('Не удалось прочитать сообщение'),
    )

    transaction.oncomplete = () => resolve()

    transaction.onerror = () => reject(
      transaction.error ?? new Error('Не удалось обновить статус сообщения'),
    )

    transaction.onabort = () => reject(
      transaction.error ?? new Error('Обновление статуса отменено'),
    )
  })
}

export async function markPendingMessageFailed(
  userId: string,
  deviceId: string,
  messageId: string,
): Promise<void> {
  const database = await openDatabase()
  const key = createMessageKey(userId, deviceId, messageId)

  return new Promise((resolve, reject) => {
    const transaction = database.transaction('messages', 'readwrite')
    const store = transaction.objectStore('messages')
    const request = store.get(key)

    request.onsuccess = () => {
      const message = request.result as StoredMessage | undefined
      if (!message) return

      store.put({ ...message, localSendStatus: 'failed' })
    }

    request.onerror = () => reject(request.error)

    transaction.oncomplete = () => {
      window.dispatchEvent(new Event('amini:message-stored'))
      resolve()
    }

    transaction.onerror = () => reject(transaction.error)
    transaction.onabort = () => reject(transaction.error)
  })
}
