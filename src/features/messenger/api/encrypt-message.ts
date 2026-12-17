
import {
  encryptAesGcm,
  generateMessageIv,
  generateMessageKey,
} from '../../../services/crypto/aes'
import { createMessageAad } from '../../../services/crypto/aad'
import { createMessageKeyEnvelopes } from './create-message-key-envelopes'

import type { ChatEncryptionKeys } from './get-chat-encryption-keys'
import type { MessageType } from '../types/message'

export interface EncryptMessageParams {
  text: string
  aadChatId: string
  senderDeviceId: string
  encryptionKeys: ChatEncryptionKeys
  chatId?: string
  recipientUserId?: string
  mentions?: string[]
}

export interface EncryptMessageContentParams {
  content: Record<string, unknown>
  messageType: MessageType
  aadChatId: string
  senderDeviceId: string
  encryptionKeys: ChatEncryptionKeys
  clientMsgId: string
  chatId?: string
  recipientUserId?: string
  mentions?: string[]
}

export interface EncryptedMessagePayload {
  client_msg_id: string
  chat_id?: string
  to?: string
  type: MessageType
  data: string
  iv: string
  keys: {
    device_id: string
    key: string
  }[]
  mentions: string[]
}

function bytesToBase64(bytes: Uint8Array): string {
  const binary = Array.from(
    bytes,
    (byte) => String.fromCharCode(byte),
  ).join('')

  return btoa(binary)
}

function validateDestination(
  chatId?: string,
  recipientUserId?: string,
): void {
  if (Boolean(chatId) === Boolean(recipientUserId)) {
    throw new Error(
      'Необходимо указать либо chatId, либо recipientUserId',
    )
  }
}

export async function encryptMessageContent({
  content,
  messageType,
  aadChatId,
  senderDeviceId,
  encryptionKeys,
  clientMsgId,
  chatId,
  recipientUserId,
  mentions = [],
}: EncryptMessageContentParams): Promise<EncryptedMessagePayload> {
  validateDestination(chatId, recipientUserId)

  if (messageType !== 'text' && messageType !== 'file') {
    throw new Error('Неподдерживаемый тип сообщения')
  }

  if (encryptionKeys.chatId !== aadChatId) {
    throw new Error('ID чата не совпадает с набором ключей')
  }

  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(
      clientMsgId,
    )
  ) {
    throw new Error('Некорректный client_msg_id')
  }

  const plaintext = new TextEncoder().encode(
    JSON.stringify(content),
  )

  if (plaintext.length === 0 || plaintext.length > 16368) {
    throw new Error('Превышен допустимый размер содержимого сообщения')
  }

  const { rawKey, cryptoKey } = await generateMessageKey()
  const iv = generateMessageIv()

  const aad = createMessageAad({
    chatId: aadChatId,
    clientMsgId,
    senderDeviceId,
  })

  const encryptedData = await encryptAesGcm(
    cryptoKey,
    plaintext,
    iv,
    aad,
  )

  const keys = await createMessageKeyEnvelopes(
    rawKey,
    encryptionKeys,
  )

  return {
    client_msg_id: clientMsgId,
    ...(chatId ? { chat_id: chatId } : { to: recipientUserId }),
    type: messageType,
    data: bytesToBase64(encryptedData),
    iv: bytesToBase64(iv),
    keys,
    mentions,
  }
}

export async function encryptMessage({
  text,
  aadChatId,
  senderDeviceId,
  encryptionKeys,
  chatId,
  recipientUserId,
  mentions = [],
}: EncryptMessageParams): Promise<EncryptedMessagePayload> {
  if (typeof text !== 'string' || [...text].length > 4000) {
    throw new Error('Сообщение должно содержать не более 4000 символов')
  }

  return encryptMessageContent({
    content: {
      v: 1,
      kind: 'text',
      text,
    },
    messageType: 'text',
    aadChatId,
    senderDeviceId,
    encryptionKeys,
    clientMsgId: crypto.randomUUID(),
    ...(chatId ? { chatId } : { recipientUserId }),
    mentions,
  })
}
