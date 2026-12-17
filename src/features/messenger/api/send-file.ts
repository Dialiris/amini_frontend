
import { getCurrentSession } from '../../auth/model/session'
import { getActiveWebSocketClient } from '../../../services/websocket/websocket-instance'
import { encryptFile } from './file-crypto'
import { uploadFile } from './files'
import { encryptMessageContent } from './encrypt-message'
import { getChatEncryptionKeys } from './get-chat-encryption-keys'
import { getDirectChatEncryptionKeys } from './get-direct-chat-encryption-keys'
import {
  replacePendingMessage,
  savePendingMessage,
} from './message-storage'

import type { MessageRecord, DecryptedFileMessage } from '../types/message'
import type { MessageSavedPayload, QueuedMessageResult } from './send-message'

interface SendFileParams {
  file: File
  chatId?: string
  recipientUserId?: string
}

function bytesToBase64(bytes: Uint8Array): string {
  const binary = Array.from(
    bytes,
    (byte) => String.fromCharCode(byte),
  ).join('')

  return btoa(binary)
}

function getSafeFileName(name: string): string {
  const basename = name.split(/[\\/]/).pop()?.trim()

  if (!basename || basename === '.' || basename === '..') {
    throw new Error('Некорректное имя файла')
  }

  return basename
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
    throw new Error('Сервер вернул некорректное подтверждение файла')
  }
}

export async function sendFile({
  file,
  chatId,
  recipientUserId,
}: SendFileParams): Promise<MessageSavedPayload | QueuedMessageResult> {
  if (Boolean(chatId) === Boolean(recipientUserId)) {
    throw new Error('Укажите либо chatId, либо recipientUserId')
  }

  if (!(file instanceof File)) {
    throw new Error('Не выбран файл')
  }

  const maxPlaintextSize = 25 * 1024 * 1024 - 16

  if (file.size > maxPlaintextSize) {
    throw new Error('Размер файла превышает допустимые 25 МиБ')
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

  const clientMsgId = crypto.randomUUID()

  const fileBytes = new Uint8Array(await file.arrayBuffer())

  const encryptedFile = await encryptFile(fileBytes, {
    chatId: actualChatId,
    clientMsgId,
    senderDeviceId: session.deviceId,
  })

  const mime = (file.type || 'application/octet-stream')
    .split(';')[0]
    .trim()
    .toLowerCase()

  const safeName = getSafeFileName(file.name)

  const uploaded = await uploadFile({
    chatId: actualChatId,
    declaredType: mime,
    encryptedBlob: encryptedFile.encryptedBlob,
  })

  const metadata: DecryptedFileMessage = {
    v: 1,
    kind: 'file',
    file_id: uploaded.file_id,
    name: safeName,
    mime,
    size: encryptedFile.originalSize,
    file_key: bytesToBase64(encryptedFile.fileKey),
    file_iv: bytesToBase64(encryptedFile.fileIv),
  }

  const encryptedPayload = await encryptMessageContent({
    content: metadata as unknown as Record<string, unknown>,
    messageType: 'file',
    aadChatId: actualChatId,
    senderDeviceId: session.deviceId,
    encryptionKeys,
    clientMsgId,
    ...(chatId
      ? { chatId: actualChatId }
      : { recipientUserId }),
  })

  const ownKey = encryptedPayload.keys.find(
    (item) => item.device_id === session.deviceId,
  )

  const pendingId = `pending:${clientMsgId}`

  const pendingMessage: MessageRecord = {
    id: pendingId,
    chat_id: actualChatId,
    sender_id: session.user.id,
    sender_device_id: session.deviceId,
    client_msg_id: clientMsgId,
    seq: Number.MAX_SAFE_INTEGER,
    type: 'file',
    data: encryptedPayload.data,
    iv: encryptedPayload.iv,
    key: ownKey?.key,
    mentions: [],
    created_at: Date.now(),
    available: true,
    decryptedFile: metadata,
    decryptionStatus: 'decrypted',
  }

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
        client_msg_id: clientMsgId,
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
    validateSavedResponse(result, clientMsgId)

    const confirmedMessage: MessageRecord = {
      ...pendingMessage,
      id: result.message_id,
      chat_id: result.chat_id,
      seq: result.seq,
      created_at: result.created_at,
      status: result.status,
    }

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
    return {
      queued: true,
      client_msg_id: clientMsgId,
    }
  }
}
