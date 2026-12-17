
import { API_CONFIG } from '../../../services/api/config'
import { openDatabase } from '../../../services/storage/indexed-db'

const DEVICE_STORAGE_KEY = 'amini_device'
const DEVICES_STORAGE_KEY = 'amini_devices'

const ACCOUNT_STORES = [
  'messages',
  'crypto-keys',
  'trusted-keys',
  'sync-cursors',
  'sync-events',
]

interface UserScopedRecord {
  key?: IDBValidKey
  userId?: string
  server?: string
}

function removeRememberedDevice(
  userId: string,
  username: string,
): void {
  const normalizedUsername = username.trim().toLowerCase()

  try {
    const rawDevices = localStorage.getItem(DEVICES_STORAGE_KEY)

    if (rawDevices) {
      const devices: Record<
        string,
        { userId?: string; username?: string; deviceId?: string }
      > = JSON.parse(rawDevices)

      if (devices[normalizedUsername]?.userId === userId) {
        delete devices[normalizedUsername]

        if (Object.keys(devices).length === 0) {
          localStorage.removeItem(DEVICES_STORAGE_KEY)
        } else {
          localStorage.setItem(
            DEVICES_STORAGE_KEY,
            JSON.stringify(devices),
          )
        }
      }
    }
  } catch {
    throw new Error('Не удалось очистить сохранённый список устройств')
  }

  try {
    const rawDevice = localStorage.getItem(DEVICE_STORAGE_KEY)

    if (rawDevice) {
      const device: unknown = JSON.parse(rawDevice)

      if (
        typeof device === 'object' &&
        device !== null &&
        'userId' in device &&
        device.userId === userId
      ) {
        localStorage.removeItem(DEVICE_STORAGE_KEY)
      }
    }
  } catch {
    throw new Error('Не удалось очистить старые данные устройства')
  }
}

async function removeIndexedDBAccountRecords(
  userId: string,
): Promise<void> {
  const database = await openDatabase()

  const availableStores = ACCOUNT_STORES.filter((storeName) =>
    database.objectStoreNames.contains(storeName),
  )

  if (availableStores.length === 0) {
    return
  }

  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(
      availableStores,
      'readwrite',
    )

    for (const storeName of availableStores) {
      const store = transaction.objectStore(storeName)
      const request = store.getAll()

      request.onsuccess = () => {
        const records = request.result as UserScopedRecord[]

        for (const record of records) {
          if (
            record.userId === userId &&
            (
              record.server === undefined ||
              record.server === API_CONFIG.baseUrl
            ) &&
            record.key !== undefined
          ) {
            store.delete(record.key)
          }
        }
      }

      request.onerror = () => {
        transaction.abort()
      }
    }

    transaction.oncomplete = () => resolve()

    transaction.onerror = () => {
      reject(
        transaction.error ??
          new Error('Не удалось очистить локальные данные аккаунта'),
      )
    }

    transaction.onabort = () => {
      reject(
        transaction.error ??
          new Error('Очистка локальных данных была отменена'),
      )
    }
  })
}

async function removeLocalPushSubscription(): Promise<void> {
  if (!('serviceWorker' in navigator)) {
    return
  }

  const registration = await navigator.serviceWorker.getRegistration('/')

  if (!registration) {
    return
  }

  const subscription = await registration.pushManager.getSubscription()

  if (subscription) {
    await subscription.unsubscribe()
  }
}

export async function clearLocalAccountData(
  userId: string,
  username: string,
): Promise<string[]> {
  const errors: string[] = []

  try {
    await removeIndexedDBAccountRecords(userId)
  } catch {
    errors.push('Не удалось полностью очистить локальную базу сообщений и ключей.')
  }

  try {
    removeRememberedDevice(userId, username)
  } catch {
    errors.push('Не удалось удалить сохранённые данные устройства.')
  }

  try {
    await removeLocalPushSubscription()
  } catch {
    errors.push('Не удалось отключить локальную Push-подписку браузера.')
  }

  return errors
}
