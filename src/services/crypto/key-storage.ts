import { API_CONFIG } from '../api/config'
import { openDatabase } from '../storage/indexed-db'

const CRYPTO_KEYS_STORE = 'crypto-keys'

export interface StoredCryptoKeyPair {
  key: string
  server: string
  userId: string
  deviceId: string
  publicKey: CryptoKey
  privateKey: CryptoKey
  createdAt: number
  backupBlob?: string
}

function createCryptoKeyId(
  userId: string,
  deviceId: string,
): string {
  return `${API_CONFIG.baseUrl}:${userId}:${deviceId}`
}

function hasSha256Hash(key: CryptoKey): boolean {
  const algorithm = key.algorithm as RsaHashedKeyAlgorithm

  return algorithm.hash.name === 'SHA-256'
}

function validateStoredKeyPair(
  record: StoredCryptoKeyPair,
  userId: string,
  deviceId: string,
): void {
  const expectedKey = createCryptoKeyId(userId, deviceId)

  if (
    record.key !== expectedKey ||
    record.server !== API_CONFIG.baseUrl ||
    record.userId !== userId ||
    record.deviceId !== deviceId
  ) {
    throw new Error(
      'Сохранённые ключи принадлежат другому серверу или устройству',
    )
  }

  if (
    record.publicKey.type !== 'public' ||
    record.privateKey.type !== 'private' ||
    record.publicKey.algorithm.name !== 'RSA-OAEP' ||
    record.privateKey.algorithm.name !== 'RSA-OAEP' ||
    !hasSha256Hash(record.publicKey) ||
    !hasSha256Hash(record.privateKey) ||
    record.privateKey.extractable
  ) {
    throw new Error('Сохранённая пара RSA-ключей повреждена')
  }

  if (
    record.publicKey.usages.length !== 1 ||
    record.publicKey.usages[0] !== 'encrypt' ||
    record.privateKey.usages.length !== 1 ||
    record.privateKey.usages[0] !== 'decrypt'
  ) {
    throw new Error('Некорректные разрешения криптографических ключей')
  }

  if (
    record.backupBlob !== undefined &&
    typeof record.backupBlob !== 'string'
  ) {
    throw new Error('Локальная резервная копия повреждена')
  }
}

export async function saveCryptoKeyPair(
  userId: string,
  deviceId: string,
  keyPair: CryptoKeyPair,
  backupBlob?: string,
): Promise<void> {
  if (!userId || !deviceId) {
    throw new Error('Не указан пользователь или идентификатор устройства')
  }

  if (
    keyPair.publicKey.type !== 'public' ||
    keyPair.privateKey.type !== 'private' ||
    keyPair.privateKey.extractable
  ) {
    throw new Error('Некорректная пара RSA-ключей')
  }

  const database = await openDatabase()
  const key = createCryptoKeyId(userId, deviceId)

  const record: StoredCryptoKeyPair = {
    key,
    server: API_CONFIG.baseUrl,
    userId,
    deviceId,
    publicKey: keyPair.publicKey,
    privateKey: keyPair.privateKey,
    createdAt: Date.now(),
    ...(backupBlob ? { backupBlob } : {}),
  }

  return new Promise((resolve, reject) => {
    const transaction = database.transaction(
      CRYPTO_KEYS_STORE,
      'readwrite',
    )

    transaction.objectStore(CRYPTO_KEYS_STORE).add(record)

    transaction.oncomplete = () => resolve()

    transaction.onerror = () => {
      reject(
        transaction.error ??
          new Error('Не удалось сохранить криптографические ключи'),
      )
    }

    transaction.onabort = () => {
      reject(
        transaction.error ??
          new Error('Сохранение криптографических ключей отменено'),
      )
    }
  })
}

export async function getCryptoKeyPair(
  userId: string,
  deviceId: string,
): Promise<StoredCryptoKeyPair | null> {
  if (!userId || !deviceId) {
    throw new Error('Не указан пользователь или идентификатор устройства')
  }

  const database = await openDatabase()
  const key = createCryptoKeyId(userId, deviceId)

  return new Promise((resolve, reject) => {
    const transaction = database.transaction(
      CRYPTO_KEYS_STORE,
      'readonly',
    )

    const request = transaction.objectStore(CRYPTO_KEYS_STORE).get(key)

    request.onsuccess = () => {
      const record = request.result as
        | StoredCryptoKeyPair
        | undefined

      if (!record) {
        resolve(null)
        return
      }

      try {
        validateStoredKeyPair(record, userId, deviceId)
        resolve(record)
      } catch (error) {
        reject(error)
      }
    }

    request.onerror = () => {
      reject(
        request.error ??
          new Error('Не удалось получить криптографические ключи'),
      )
    }
  })
}