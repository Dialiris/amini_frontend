const BACKUP_ITERATIONS = 600_000
const BACKUP_SALT_LENGTH = 16
const BACKUP_IV_LENGTH = 12
const BACKUP_VERSION = 1
const MAX_BACKUP_BYTES = 65_536

function toBase64(bytes: Uint8Array): string {
  let binary = ''

  for (const byte of bytes) {
    binary += String.fromCharCode(byte)
  }

  return btoa(binary)
}

export async function createEncryptedKeyBackup(
  keyPair: CryptoKeyPair,
  userId: string,
  deviceId: string,
  fingerprint: string,
  passphrase: string,
): Promise<string> {
  if (!globalThis.crypto?.subtle) {
    throw new Error('Web Crypto API недоступен')
  }

  if (!userId || !deviceId || !fingerprint || !passphrase) {
    throw new Error('Недостаточно данных для создания резервной копии')
  }

  if (
    keyPair.privateKey.type !== 'private' ||
    !keyPair.privateKey.extractable ||
    keyPair.privateKey.algorithm.name !== 'RSA-OAEP'
  ) {
    throw new Error('Закрытый ключ нельзя экспортировать')
  }

  const pkcs8 = await crypto.subtle.exportKey(
    'pkcs8',
    keyPair.privateKey,
  )

  const backupJson = JSON.stringify({
    keys: [
      {
        fingerprint,
        pkcs8: toBase64(new Uint8Array(pkcs8)),
      },
    ],
  })

  const plaintext = new TextEncoder().encode(backupJson)
  const passwordBytes = new TextEncoder().encode(
    passphrase.normalize('NFC'),
  )

  const salt = crypto.getRandomValues(
    new Uint8Array(BACKUP_SALT_LENGTH),
  )

  const iv = crypto.getRandomValues(
    new Uint8Array(BACKUP_IV_LENGTH),
  )

  const passwordKey = await crypto.subtle.importKey(
    'raw',
    passwordBytes,
    'PBKDF2',
    false,
    ['deriveKey'],
  )

  const encryptionKey = await crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt,
      iterations: BACKUP_ITERATIONS,
      hash: 'SHA-256',
    },
    passwordKey,
    {
      name: 'AES-GCM',
      length: 256,
    },
    false,
    ['encrypt'],
  )

  const additionalData = new TextEncoder().encode(
    `amini-key-backup-1:${userId}:${deviceId}`,
  )

  const encrypted = await crypto.subtle.encrypt(
    {
      name: 'AES-GCM',
      iv,
      additionalData,
      tagLength: 128,
    },
    encryptionKey,
    plaintext,
  )

  const encryptedBytes = new Uint8Array(encrypted)

  const blob = new Uint8Array(
    1 + salt.length + iv.length + encryptedBytes.length,
  )

  blob[0] = BACKUP_VERSION
  blob.set(salt, 1)
  blob.set(iv, 1 + salt.length)
  blob.set(encryptedBytes, 1 + salt.length + iv.length)

  if (blob.length > MAX_BACKUP_BYTES) {
    throw new Error('Размер резервной копии превышает лимит сервера')
  }

  return toBase64(blob)
}