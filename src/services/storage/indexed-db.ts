
const DB_NAME = 'amini-db'
const DB_VERSION = 5

const SYNC_STORE = 'sync-cursors'
const SYNC_EVENTS_STORE = 'sync-events'
const CRYPTO_KEYS_STORE = 'crypto-keys'
const TRUSTED_KEYS_STORE = 'trusted-keys'
const MESSAGES_STORE = 'messages'

let databasePromise: Promise<IDBDatabase> | null = null

export function openDatabase(): Promise<IDBDatabase> {
  if (databasePromise) return databasePromise

  databasePromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION)

    request.onupgradeneeded = () => {
      const database = request.result

      if (!database.objectStoreNames.contains(SYNC_STORE)) {
        database.createObjectStore(SYNC_STORE, {
          keyPath: 'key',
        })
      }

      if (!database.objectStoreNames.contains(SYNC_EVENTS_STORE)) {
        database.createObjectStore(SYNC_EVENTS_STORE, {
          keyPath: 'key',
        })
      }

      if (!database.objectStoreNames.contains(CRYPTO_KEYS_STORE)) {
        database.createObjectStore(CRYPTO_KEYS_STORE, {
          keyPath: 'key',
        })
      }

      if (!database.objectStoreNames.contains(TRUSTED_KEYS_STORE)) {
        database.createObjectStore(TRUSTED_KEYS_STORE, { keyPath: 'key' })
      }

      if (!database.objectStoreNames.contains(MESSAGES_STORE)) {
        database.createObjectStore(MESSAGES_STORE, { keyPath: 'key' })
      }
    }

    request.onsuccess = () => {
      const database = request.result

      database.onversionchange = () => {
        database.close()
        databasePromise = null
      }

      resolve(database)
    }

    request.onerror = () => {
      databasePromise = null
      reject(request.error ?? new Error('Не удалось открыть IndexedDB'))
    }

    request.onblocked = () => {
      databasePromise = null
      reject(new Error('Открытие IndexedDB заблокировано другой вкладкой'))
    }
  })

  return databasePromise
}
