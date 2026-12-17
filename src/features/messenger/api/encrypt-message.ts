
import {
  encryptAesGcm,
  generateMessageIv,
  generateMessageKey,
} from '../../../services/crypto/aes'
import { createMessageAad } from '../../../services/crypto/aad'
import { createMessageKeyEnvelopes } from './create-message-key-envelopes'

import type { ChatEncryptionKeys } from './get-chat-encryption-keys'

export interface EncryptMessageParams {
  text: string
  aadChatId: string
  senderDeviceId: string
  encryptionKeys: ChatEncryptionKeys
  chatId?: string
  recipientUserId?: string
  mentions?: string[]
}

export interface EncryptedMessagePayload {
  client_msg_id: string
  chat_id?: string
  to?: string
  type: 'text'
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

  if (Boolean(chatId) === Boolean(recipientUserId)) {
    throw new Error(
      'Необходимо указать либо chatId, либо recipientUserId',
    )
  }

  if (encryptionKeys.chatId !== aadChatId) {
    throw new Error('ID чата не совпадает с набором ключей')
  }

  const clientMsgId = crypto.randomUUID()

  const plaintext = new TextEncoder().encode(
    JSON.stringify({
      v: 1,
      kind: 'text',
      text,
    }),
  )

  if (plaintext.length > 16368) {
    throw new Error('Превышен допустимый размер сообщения')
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
    type: 'text',
    data: bytesToBase64(encryptedData),
    iv: bytesToBase64(iv),
    keys,
    mentions,
  }
}
