
import { decryptFile } from './file-crypto'
import { downloadFile } from './files'

import type { MessageRecord } from '../types/message'

const FILE_TAG_LENGTH = 16
const MAX_PLAINTEXT_SIZE = 25 * 1024 * 1024 - FILE_TAG_LENGTH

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

export async function downloadAndDecryptFile(
  message: MessageRecord,
): Promise<Uint8Array> {
  if (message.type !== 'file' || !message.decryptedFile) {
    throw new Error('Сообщение не содержит расшифрованных метаданных файла')
  }

  const metadata = message.decryptedFile

  if (
    !Number.isSafeInteger(metadata.size) ||
    metadata.size < 0 ||
    metadata.size > MAX_PLAINTEXT_SIZE
  ) {
    throw new Error('Некорректный размер вложения')
  }

  const fileKey = base64ToBytes(metadata.file_key)
  const fileIv = base64ToBytes(metadata.file_iv)

  if (fileKey.length !== 32 || fileIv.length !== 12) {
    throw new Error('Некорректные параметры шифрования вложения')
  }

  const encryptedBlob = await downloadFile(metadata.file_id)

  if (encryptedBlob.length !== metadata.size + FILE_TAG_LENGTH) {
    throw new Error('Размер скачанного вложения не совпадает с метаданными')
  }

  const plaintext = await decryptFile(
    encryptedBlob,
    fileKey,
    fileIv,
    {
      chatId: message.chat_id,
      clientMsgId: message.client_msg_id,
      senderDeviceId: message.sender_device_id,
    },
  )

  if (plaintext.length !== metadata.size) {
    throw new Error('Размер расшифрованного файла не совпадает с метаданными')
  }

  return plaintext
}
