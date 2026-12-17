
const BACKUP_ITERATIONS = 600_000
const BACKUP_SALT_LENGTH = 16
const BACKUP_IV_LENGTH = 12
const BACKUP_VERSION = 1
const BACKUP_TAG_LENGTH = 16
const MAX_BACKUP_BYTES = 65_536

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

export interface DecryptedBackupKey {
  fingerprint: string
  privateKey: CryptoKey
  publicKey: CryptoKey
}

interface BackupJson {
  keys: Array<{
    fingerprint: string
    pkcs8: string
  }>
}

function toBase64(bytes: Uint8Array): string {
  let binary = ''

  for (const byte of bytes) {
    binary += String.fromCharCode(byte)
  }

  return btoa(binary)
}

function fromBase64(value: string): Uint8Array {
  if (
    !value ||
    !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value)
  ) {
    throw new Error('Некорректный Base64 в резервной копии')
  }

  const binary = atob(value)

  return Uint8Array.from(
    binary,
    (character) => character.charCodeAt(0),
  )
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return Uint8Array.from(bytes).buffer as ArrayBuffer
}

async function calculateFingerprint(
  publicKey: CryptoKey,
): Promise<string> {
  const spki = await crypto.subtle.exportKey('spki', publicKey)
  const digest = await crypto.subtle.digest('SHA-256', spki)

  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')
}

async function importBackupPrivateKey(
  pkcs8Base64: string,
  expectedFingerprint: string,
): Promise<DecryptedBackupKey> {
  const pkcs8 = fromBase64(pkcs8Base64)

  const privateKey = await crypto.subtle.importKey(
    'pkcs8',
    toArrayBuffer(pkcs8),
    {
      name: 'RSA-OAEP',
      hash: 'SHA-256',
    },
    true,
    ['decrypt'],
  )

  const algorithm = privateKey.algorithm as RsaHashedKeyAlgorithm

  if (
    privateKey.type !== 'private' ||
    privateKey.algorithm.name !== 'RSA-OAEP' ||
    algorithm.hash.name !== 'SHA-256' ||
    ![2048, 3072].includes(algorithm.modulusLength)
  ) {
    throw new Error('Резервная копия содержит неподдерживаемый RSA-ключ')
  }

  const privateJwk = await crypto.subtle.exportKey('jwk', privateKey)

  if (!privateJwk.n || !privateJwk.e) {
    throw new Error('Не удалось проверить публичную часть RSA-ключа')
  }

  const publicKey = await crypto.subtle.importKey(
    'jwk',
    {
      kty: 'RSA',
      n: privateJwk.n,
      e: privateJwk.e,
      alg: 'RSA-OAEP-256',
      ext: true,
      key_ops: ['encrypt'],
    },
    {
      name: 'RSA-OAEP',
      hash: 'SHA-256',
    },
    true,
    ['encrypt'],
  )

  const actualFingerprint = await calculateFingerprint(publicKey)

  if (actualFingerprint !== expectedFingerprint) {
    throw new Error(
      'Fingerprint приватного ключа не совпадает с резервной копией',
    )
  }

  return {
    fingerprint: actualFingerprint,
    privateKey,
    publicKey,
  }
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

export async function decryptKeyBackup(
  encryptedBlob: string,
  userId: string,
  sourceDeviceId: string,
  passphrase: string,
): Promise<DecryptedBackupKey[]> {
  if (!globalThis.crypto?.subtle) {
    throw new Error('Web Crypto API недоступен')
  }

  if (
    !UUID_PATTERN.test(userId) ||
    !UUID_PATTERN.test(sourceDeviceId) ||
    !passphrase
  ) {
    throw new Error('Некорректные данные для восстановления ключей')
  }

  const blob = fromBase64(encryptedBlob)

  if (
    blob.length > MAX_BACKUP_BYTES ||
    blob.length < 1 + BACKUP_SALT_LENGTH + BACKUP_IV_LENGTH + BACKUP_TAG_LENGTH
  ) {
    throw new Error('Некорректный размер резервной копии')
  }

  if (blob[0] !== BACKUP_VERSION) {
    throw new Error('Версия резервной копии не поддерживается')
  }

  const salt = blob.slice(1, 1 + BACKUP_SALT_LENGTH)
  const iv = blob.slice(
    1 + BACKUP_SALT_LENGTH,
    1 + BACKUP_SALT_LENGTH + BACKUP_IV_LENGTH,
  )
  const ciphertext = blob.slice(
    1 + BACKUP_SALT_LENGTH + BACKUP_IV_LENGTH,
  )

  const passwordBytes = new TextEncoder().encode(
    passphrase.normalize('NFC'),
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
    ['decrypt'],
  )

  const additionalData = new TextEncoder().encode(
    `amini-key-backup-1:${userId}:${sourceDeviceId}`,
  )

  let plaintext: ArrayBuffer

  try {
    plaintext = await crypto.subtle.decrypt(
      {
        name: 'AES-GCM',
        iv,
        additionalData,
        tagLength: 128,
      },
      encryptionKey,
      toArrayBuffer(ciphertext),
    )
  } catch {
    throw new Error(
      'Не удалось расшифровать резервную копию. Проверь парольную фразу и устройство-источник.',
    )
  }

  let parsed: unknown

  try {
    parsed = JSON.parse(
      new TextDecoder('utf-8', { fatal: true }).decode(plaintext),
    )
  } catch {
    throw new Error('Резервная копия содержит некорректные данные')
  }

  if (
    typeof parsed !== 'object' ||
    parsed === null ||
    !('keys' in parsed) ||
    !Array.isArray((parsed as BackupJson).keys) ||
    (parsed as BackupJson).keys.length === 0
  ) {
    throw new Error('В резервной копии не найдены приватные ключи')
  }

  const entries = (parsed as BackupJson).keys
  const fingerprints = new Set<string>()
  const result: DecryptedBackupKey[] = []

  for (const entry of entries) {
    if (
      !entry ||
      typeof entry.fingerprint !== 'string' ||
      !/^[0-9a-f]{64}$/.test(entry.fingerprint) ||
      typeof entry.pkcs8 !== 'string' ||
      fingerprints.has(entry.fingerprint)
    ) {
      throw new Error('Резервная копия содержит некорректную запись ключа')
    }

    fingerprints.add(entry.fingerprint)

    result.push(
      await importBackupPrivateKey(
        entry.pkcs8,
        entry.fingerprint,
      ),
    )
  }

  return result
}
