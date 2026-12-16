import { decryptAesGcm } from '../../../services/crypto/aes'
import { decryptAesKey } from '../../../services/crypto/rsa'
import { createMessageAad } from '../../../services/crypto/aad'

import type {
  DecryptedTextMessage,
  EncryptedMessage,
} from '../types/message'

function base64ToBytes(value: string): Uint8Array {
  if (
    !value ||
    !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value)
  ) {
    throw new Error('Некорректный Base64')
  }

  const binary = atob(value)

  return Uint8Array.from(
    binary,
    (character) => character.charCodeAt(0),
  )
}

function parseTextMessage(
  plaintext: Uint8Array,
  messageType: string,
): DecryptedTextMessage {
  const json = new TextDecoder('utf-8', { fatal: true }).decode(plaintext)
  const value: unknown = JSON.parse(json)

  if (
    typeof value !== 'object' ||
    value === null ||
    !('v' in value) ||
    !('kind' in value)
  ) {
    throw new Error('Некорректный формат содержимого сообщения')
  }

  if (value.v !== 1 || value.kind !== 'text' || messageType !== 'text') {
    throw new UnsupportedMessageError()
  }

  if (!('text' in value) || typeof value.text !== 'string') {
    throw new Error('В текстовом сообщении отсутствует текст')
  }

  if ([...value.text].length > 4000) {
    throw new Error('Превышена допустимая длина сообщения')
  }

  return {
    v: 1,
    kind: 'text',
    text: value.text,
  }
}

export class UnsupportedMessageError extends Error {
  constructor() {
    super('Формат сообщения пока не поддерживается')
    this.name = 'UnsupportedMessageError'
  }
}

export type MessageDecryptionResult =
  | { status: 'decrypted'; text: string }
  | { status: 'unavailable' }
  | { status: 'unsupported' }

export async function decryptMessage(
  message: EncryptedMessage,
  privateKey: CryptoKey,
): Promise<MessageDecryptionResult> {
  if (message.available === false) {
    return { status: 'unavailable' }
  }

  if (!message.data || !message.iv || !message.key) {
    throw new Error('В сообщении отсутствуют данные для расшифровки')
  }

  try {
    const encryptedAesKey = base64ToBytes(message.key)
    const encryptedData = base64ToBytes(message.data)
    const iv = base64ToBytes(message.iv)

    if (iv.length !== 12) {
      throw new Error('Некорректная длина IV')
    }

    const aesKey = await decryptAesKey(
      encryptedAesKey,
      privateKey,
    )

    const aad = createMessageAad({
      chatId: message.chat_id,
      clientMsgId: message.client_msg_id,
      senderDeviceId: message.sender_device_id,
    })

    const aesKeyBuffer = new ArrayBuffer(aesKey.byteLength)
    new Uint8Array(aesKeyBuffer).set(aesKey)

    const cryptoKey = await crypto.subtle.importKey(
    'raw',
    aesKeyBuffer,
    { name: 'AES-GCM' },
    false,
    ['decrypt'],
    )

    const plaintext = await decryptAesGcm(
      cryptoKey,
      encryptedData,
      iv,
      aad,
    )

    const parsed = parseTextMessage(plaintext, message.type)

    return {
      status: 'decrypted',
      text: parsed.text,
    }
  } catch (error) {
    if (error instanceof UnsupportedMessageError) {
      return { status: 'unsupported' }
    }

    throw error
  }
}