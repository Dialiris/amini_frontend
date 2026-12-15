
const RSA_HASH = 'SHA-256'

function toArrayBuffer(data: Uint8Array): ArrayBuffer {
  return Uint8Array.from(data).buffer as ArrayBuffer
}

export async function encryptAesKey(
  aesKey: Uint8Array,
  recipientPublicKey: CryptoKey,
): Promise<Uint8Array> {
  if (!globalThis.crypto?.subtle) {
    throw new Error('Web Crypto API недоступен')
  }

  if (
    recipientPublicKey.type !== 'public' ||
    recipientPublicKey.algorithm.name !== 'RSA-OAEP'
  ) {
    throw new Error('Ожидается публичный ключ RSA-OAEP')
  }

  if ((recipientPublicKey.algorithm as RsaHashedKeyAlgorithm).hash.name !== RSA_HASH) {
    throw new Error('Ожидается RSA-OAEP с SHA-256')
  }

  if (aesKey.length !== 32) {
    throw new Error('AES-256 ключ должен содержать 32 байта')
  }

  const encrypted = await crypto.subtle.encrypt(
    { name: 'RSA-OAEP' },
    recipientPublicKey,
    toArrayBuffer(aesKey),
  )

  return new Uint8Array(encrypted)
}

export async function decryptAesKey(
  encryptedAesKey: Uint8Array,
  recipientPrivateKey: CryptoKey,
): Promise<Uint8Array> {
  if (!globalThis.crypto?.subtle) {
    throw new Error('Web Crypto API недоступен')
  }

  if (
    recipientPrivateKey.type !== 'private' ||
    recipientPrivateKey.algorithm.name !== 'RSA-OAEP'
  ) {
    throw new Error('Ожидается приватный ключ RSA-OAEP')
  }

  if ((recipientPrivateKey.algorithm as RsaHashedKeyAlgorithm).hash.name !== RSA_HASH) {
    throw new Error('Ожидается RSA-OAEP с SHA-256')
  }

  const decrypted = await crypto.subtle.decrypt(
    { name: 'RSA-OAEP' },
    recipientPrivateKey,
    toArrayBuffer(encryptedAesKey),
  )

  const rawKey = new Uint8Array(decrypted)

  if (rawKey.length !== 32) {
    throw new Error('Расшифрованный AES-ключ должен содержать 32 байта')
  }

  return rawKey
}
