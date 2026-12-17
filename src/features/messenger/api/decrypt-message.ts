import { decryptAesGcm } from '../../../services/crypto/aes'
import { decryptAesKey } from '../../../services/crypto/rsa'
import { createMessageAad } from '../../../services/crypto/aad'

import type {
  DecryptedFileMessage,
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

function containsControlCharacters(value: string): boolean {
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index)

    if (code <= 0x1f || code === 0x7f) {
      return true
    }
  }

  return false
}

function parseTextMessage(
  value: Record<string, unknown>,
): DecryptedTextMessage {
  if (
    value.v !== 1 ||
    value.kind !== 'text' ||
    typeof value.text !== 'string'
  ) {
    throw new Error('Некорректный формат текстового сообщения')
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

function parseFileMessage(
  value: Record<string, unknown>,
): DecryptedFileMessage {
  if (
    value.v !== 1 ||
    value.kind !== 'file' ||
    typeof value.file_id !== 'string' ||
    typeof value.name !== 'string' ||
    typeof value.mime !== 'string' ||
    typeof value.size !== 'number' ||
    !Number.isSafeInteger(value.size) ||
    typeof value.file_key !== 'string' ||
    typeof value.file_iv !== 'string'
  ) {
    throw new Error('Некорректные метаданные вложения')
  }

  const uuidPattern =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

  if (!uuidPattern.test(value.file_id)) {
    throw new Error('Некорректный идентификатор вложения')
  }

  if (
    value.name.length === 0 ||
    value.name.length > 255 ||
    value.name === '.' ||
    value.name === '..' ||
    /[/\\]/.test(value.name) ||
    containsControlCharacters(value.name)
  ) {
    throw new Error('Некорректное имя вложения')
  }

  if (
    !/^[a-zA-Z0-9!#$&^_.+-]+\/[a-zA-Z0-9!#$&^_.+-]+$/.test(value.mime)
  ) {
    throw new Error('Некорректный MIME-тип вложения')
  }

  const maxPlaintextSize = 25 * 1024 * 1024 - 16

  if (value.size < 0 || value.size > maxPlaintextSize) {
    throw new Error('Некорректный размер вложения')
  }

  if (base64ToBytes(value.file_key).length !== 32) {
    throw new Error('Ключ вложения должен содержать ровно 32 байта')
  }

  if (base64ToBytes(value.file_iv).length !== 12) {
    throw new Error('IV вложения должен содержать ровно 12 байт')
  }

  return {
    v: 1,
    kind: 'file',
    file_id: value.file_id,
    name: value.name,
    mime: value.mime,
    size: value.size,
    file_key: value.file_key,
    file_iv: value.file_iv,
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
  | { status: 'decrypted'; file: DecryptedFileMessage }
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

    const content = value as Record<string, unknown>

    if (message.type === 'text' && content.kind === 'text') {
      const parsed = parseTextMessage(content)
      return { status: 'decrypted', text: parsed.text }
    }

    if (message.type === 'file' && content.kind === 'file') {
      const parsed = parseFileMessage(content)
      return { status: 'decrypted', file: parsed }
    }

    throw new UnsupportedMessageError()
  } catch (error) {
    if (error instanceof UnsupportedMessageError) {
      return { status: 'unsupported' }
    }

    throw error
  }
}