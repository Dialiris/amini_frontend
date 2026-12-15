function toArrayBuffer(data: Uint8Array): ArrayBuffer {
  return Uint8Array.from(data).buffer as ArrayBuffer
}

const AES_KEY_LENGTH = 32
const AES_IV_LENGTH = 12
const AES_TAG_LENGTH = 128

export interface GeneratedMessageKey {
  rawKey: Uint8Array
  cryptoKey: CryptoKey
}

export function generateMessageKey(): Promise<GeneratedMessageKey> {
  if (!globalThis.crypto?.subtle) {
    throw new Error('Web Crypto API недоступен')
  }

  const rawKey = crypto.getRandomValues(
    new Uint8Array(AES_KEY_LENGTH),
  )

  return crypto.subtle.importKey(
    'raw',
    rawKey,
    { name: 'AES-GCM' },
    false,
    ['encrypt', 'decrypt'],
  ).then((cryptoKey) => ({
    rawKey,
    cryptoKey,
  }))
}

export function generateMessageIv(): Uint8Array {
  if (!globalThis.crypto?.subtle) {
    throw new Error('Web Crypto API недоступен')
  }

  return crypto.getRandomValues(
    new Uint8Array(AES_IV_LENGTH),
  )
}

export async function encryptAesGcm(
  key: CryptoKey,
  plaintext: Uint8Array,
  iv: Uint8Array,
  aad: Uint8Array,
): Promise<Uint8Array> {
  if (key.algorithm.name !== 'AES-GCM') {
    throw new Error('Ожидается ключ AES-GCM')
  }

  if (iv.length !== AES_IV_LENGTH) {
    throw new Error('IV должен содержать ровно 12 байт')
  }

  if ((key.algorithm as AesKeyAlgorithm).length !== 256) {
    throw new Error('Ожидается AES-256')
  }

  const encrypted = await crypto.subtle.encrypt(
    {
      name: 'AES-GCM',
      iv: toArrayBuffer(iv),
      additionalData: toArrayBuffer(aad),
      tagLength: AES_TAG_LENGTH,
    },
    key,
    toArrayBuffer(plaintext),
  )

  return new Uint8Array(encrypted)
}

export async function decryptAesGcm(
  key: CryptoKey,
  encryptedData: Uint8Array,
  iv: Uint8Array,
  aad: Uint8Array,
): Promise<Uint8Array> {
  if (key.algorithm.name !== 'AES-GCM') {
    throw new Error('Ожидается ключ AES-GCM')
  }

  if (iv.length !== AES_IV_LENGTH) {
    throw new Error('IV должен содержать ровно 12 байт')
  }

  if ((key.algorithm as AesKeyAlgorithm).length !== 256) {
    throw new Error('Ожидается AES-256')
  }

  if (encryptedData.length < 16) {
    throw new Error('Некорректный AES-GCM шифртекст')
  }

  const decrypted = await crypto.subtle.decrypt(
    {
      name: 'AES-GCM',
      iv: toArrayBuffer(iv),
      additionalData: toArrayBuffer(aad),
      tagLength: AES_TAG_LENGTH,
    },
    key,
    toArrayBuffer(encryptedData),
  )

  return new Uint8Array(decrypted)
}
