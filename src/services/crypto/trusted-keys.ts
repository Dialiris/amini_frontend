
import { API_CONFIG } from '../api/config'
import { openDatabase } from '../storage/indexed-db'

const TRUSTED_KEYS_STORE = 'trusted-keys'

export interface TrustedKey {
  key: string
  server: string
  userId: string
  deviceId: string
  fingerprint: string
  trustedAt: number
}

export type FingerprintStatus =
  | 'first-contact'
  | 'unchanged'
  | 'changed'

function createTrustedKeyId(
  server: string,
  userId: string,
  deviceId: string,
): string {
  return JSON.stringify([server, userId, deviceId])
}

function validateFingerprint(fingerprint: string): void {
  if (!/^[0-9a-f]{64}$/.test(fingerprint)) {
    throw new Error('Некорректный формат отпечатка ключа')
  }
}

export async function checkTrustedFingerprint(
  userId: string,
  deviceId: string,
  fingerprint: string,
): Promise<FingerprintStatus> {
  if (!userId || !deviceId) {
    throw new Error('Не указан пользователь или устройство')
  }

  validateFingerprint(fingerprint)

  const database = await openDatabase()
  const key = createTrustedKeyId(
    API_CONFIG.baseUrl,
    userId,
    deviceId,
  )

  return new Promise((resolve, reject) => {
    const transaction = database.transaction(
      TRUSTED_KEYS_STORE,
      'readwrite',
    )

    const store = transaction.objectStore(TRUSTED_KEYS_STORE)
    const request = store.get(key)

    let status: FingerprintStatus = 'first-contact'

    request.onsuccess = () => {
      const existing = request.result as TrustedKey | undefined

      if (existing) {
        status =
          existing.fingerprint === fingerprint
            ? 'unchanged'
            : 'changed'

        return
      }

      const record: TrustedKey = {
        key,
        server: API_CONFIG.baseUrl,
        userId,
        deviceId,
        fingerprint,
        trustedAt: Date.now(),
      }

      store.add(record)
    }

    request.onerror = () => {
      transaction.abort()
    }

    transaction.oncomplete = () => resolve(status)

    transaction.onerror = () => {
      reject(
        transaction.error ??
          new Error('Не удалось проверить доверенный ключ'),
      )
    }

    transaction.onabort = () => {
      reject(
        transaction.error ??
          new Error('Проверка доверенного ключа отменена'),
      )
    }
  })
}

/**
 * Вызывается только после явного подтверждения
 * пользователем изменения публичного ключа.
 */
export async function confirmTrustedFingerprintChange(
  userId: string,
  deviceId: string,
  fingerprint: string,
): Promise<void> {
  if (!userId || !deviceId) {
    throw new Error('Не указан пользователь или устройство')
  }

  validateFingerprint(fingerprint)

  const database = await openDatabase()
  const key = createTrustedKeyId(
    API_CONFIG.baseUrl,
    userId,
    deviceId,
  )

  const record: TrustedKey = {
    key,
    server: API_CONFIG.baseUrl,
    userId,
    deviceId,
    fingerprint,
    trustedAt: Date.now(),
  }

  return new Promise((resolve, reject) => {
    const transaction = database.transaction(
      TRUSTED_KEYS_STORE,
      'readwrite',
    )

    transaction.objectStore(TRUSTED_KEYS_STORE).put(record)

    transaction.oncomplete = () => resolve()

    transaction.onerror = () => {
      reject(
        transaction.error ??
          new Error('Не удалось обновить доверенный ключ'),
      )
    }

    transaction.onabort = () => {
      reject(
        transaction.error ??
          new Error('Обновление доверенного ключа отменено'),
      )
    }
  })
}
