
import {
  decryptAesGcm,
  encryptAesGcm,
  generateMessageIv,
  generateMessageKey,
} from '../../../services/crypto/aes'
import { createFileAad } from '../../../services/crypto/aad'

import type { MessageAadParams } from '../../../services/crypto/aad'

const FILE_KEY_LENGTH = 32
const FILE_IV_LENGTH = 12
const FILE_TAG_LENGTH = 16
const MAX_ENCRYPTED_FILE_SIZE = 25 * 1024 * 1024

export interface EncryptedFile {
  encryptedBlob: Uint8Array
  fileKey: Uint8Array
  fileIv: Uint8Array
  originalSize: number
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return Uint8Array.from(bytes).buffer as ArrayBuffer
}

export async function encryptFile(
  file: Uint8Array,
  aadParams: MessageAadParams,
): Promise<EncryptedFile> {

  if (file.length + FILE_TAG_LENGTH > MAX_ENCRYPTED_FILE_SIZE) {
    throw new Error('Размер файла превышает допустимые 25 МиБ')
  }

  const { rawKey, cryptoKey } = await generateMessageKey()
  const iv = generateMessageIv()
  const aad = createFileAad(aadParams)

  const encryptedBlob = await encryptAesGcm(
    cryptoKey,
    file,
    iv,
    aad,
  )

  return {
    encryptedBlob,
    fileKey: rawKey,
    fileIv: iv,
    originalSize: file.length,
  }
}

export async function decryptFile(
  encryptedBlob: Uint8Array,
  fileKey: Uint8Array,
  fileIv: Uint8Array,
  aadParams: MessageAadParams,
): Promise<Uint8Array> {
  if (fileKey.length !== FILE_KEY_LENGTH) {
    throw new Error('Ключ файла должен содержать ровно 32 байта')
  }

  if (fileIv.length !== FILE_IV_LENGTH) {
    throw new Error('IV файла должен содержать ровно 12 байт')
  }

  if (
    encryptedBlob.length < FILE_TAG_LENGTH ||
    encryptedBlob.length > MAX_ENCRYPTED_FILE_SIZE
  ) {
    throw new Error('Некорректный размер зашифрованного файла')
  }

  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    toArrayBuffer(fileKey),
    { name: 'AES-GCM' },
    false,
    ['decrypt'],
  )

  const aad = createFileAad(aadParams)

  return decryptAesGcm(
    cryptoKey,
    encryptedBlob,
    fileIv,
    aad,
  )
}
