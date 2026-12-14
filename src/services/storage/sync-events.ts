
import { API_CONFIG } from '../api/config'
import { openDatabase } from './indexed-db'

export interface StoredSyncEvent {
  key: string
  server: string
  userId: string
  deviceId: string
  seq: number
  type: string
  payload: unknown
  processed: boolean
}

interface SyncCursorRecord {
  key: string
  server: string
  userId: string
  deviceId: string
  lastSeq: number
  updatedAt: number
}

interface SyncEventInput {
  seq: number
  type: string
  payload: unknown
}

function createIdentityKey(
  server: string,
  userId: string,
  deviceId: string,
): string {
  return `${server}:${userId}:${deviceId}`
}

export async function saveSyncBatch(
  userId: string,
  deviceId: string,
  events: SyncEventInput[],
  lastSeq: number,
): Promise<void> {
  if (!Number.isSafeInteger(lastSeq) || lastSeq < 0) {
    throw new Error('Некорректный курсор синхронизации')
  }

  if (
    events.some(
      (event) =>
        !Number.isSafeInteger(event.seq) ||
        event.seq < 0 ||
        event.seq > lastSeq ||
        !event.type,
    )
  ) {
    throw new Error('Получены некорректные события синхронизации')
  }

  const database = await openDatabase()
  const server = API_CONFIG.baseUrl
  const identityKey = createIdentityKey(server, userId, deviceId)

  return new Promise((resolve, reject) => {
    const transaction = database.transaction(
      ['sync-cursors', 'sync-events'],
      'readwrite',
    )

    const cursorStore = transaction.objectStore('sync-cursors')
    const eventStore = transaction.objectStore('sync-events')

    const cursorRequest = cursorStore.get(identityKey)

    cursorRequest.onsuccess = () => {
      const current = cursorRequest.result as SyncCursorRecord | undefined

      if (current && lastSeq < current.lastSeq) {
        transaction.abort()
        return
      }

      for (const event of events) {
        const key = `${identityKey}:${event.seq}`
        const request = eventStore.get(key)

        request.onsuccess = () => {
          const existing = request.result as StoredSyncEvent | undefined

          const record: StoredSyncEvent = {
            key,
            server,
            userId,
            deviceId,
            ...event,
            processed: existing?.processed ?? false,
          }

          eventStore.put(record)
        }
      }

      const cursorRecord: SyncCursorRecord = {
        key: identityKey,
        server,
        userId,
        deviceId,
        lastSeq,
        updatedAt: Date.now(),
      }

      cursorStore.put(cursorRecord)
    }

    transaction.oncomplete = () => resolve()

    transaction.onerror = () => {
      reject(
        transaction.error ??
          new Error('Не удалось сохранить события синхронизации'),
      )
    }

    transaction.onabort = () => {
      reject(
        transaction.error ??
          new Error('Транзакция синхронизации отменена'),
      )
    }
  })
}

export async function getPendingSyncEvents(
  userId: string,
  deviceId: string,
): Promise<StoredSyncEvent[]> {
  const database = await openDatabase()
  const server = API_CONFIG.baseUrl
  const identityKey = createIdentityKey(server, userId, deviceId)

  return new Promise((resolve, reject) => {
    const transaction = database.transaction('sync-events', 'readonly')
    const store = transaction.objectStore('sync-events')
    const request = store.getAll()

    request.onsuccess = () => {
      const records = request.result as StoredSyncEvent[]

      resolve(
        records
          .filter(
            (event) =>
              event.key.startsWith(`${identityKey}:`) &&
              !event.processed,
          )
          .sort((a, b) => a.seq - b.seq),
      )
    }

    request.onerror = () => {
      reject(
        request.error ??
          new Error('Не удалось получить события синхронизации'),
      )
    }
  })
}


export async function markSyncEventProcessed(
  userId: string,
  deviceId: string,
  seq: number,
): Promise<void> {
  if (!Number.isSafeInteger(seq) || seq < 0) {
    throw new Error('Некорректный номер события синхронизации')
  }

  const database = await openDatabase()
  const server = API_CONFIG.baseUrl
  const identityKey = createIdentityKey(server, userId, deviceId)
  const key = `${identityKey}:${seq}`

  return new Promise((resolve, reject) => {
    const transaction = database.transaction('sync-events', 'readwrite')
    const store = transaction.objectStore('sync-events')
    const request = store.get(key)

    request.onsuccess = () => {
      const record = request.result as StoredSyncEvent | undefined

      if (!record) {
        transaction.abort()
        return
      }

      store.put({
        ...record,
        processed: true,
      })
    }

    transaction.oncomplete = () => resolve()

    transaction.onerror = () => {
      reject(
        transaction.error ??
          new Error('Не удалось отметить событие обработанным'),
      )
    }

    transaction.onabort = () => {
      reject(
        transaction.error ??
          new Error('Событие не найдено или обновление отменено'),
      )
    }
  })
}


export async function getStoredSyncCursor(
  userId: string,
  deviceId: string,
): Promise<number> {
  const database = await openDatabase()
  const server = API_CONFIG.baseUrl
  const identityKey = createIdentityKey(server, userId, deviceId)

  return new Promise((resolve, reject) => {
    const transaction = database.transaction('sync-cursors', 'readonly')
    const store = transaction.objectStore('sync-cursors')
    const request = store.get(identityKey)

    request.onsuccess = () => {
      const record = request.result as SyncCursorRecord | undefined
      resolve(record?.lastSeq ?? 0)
    }

    request.onerror = () => {
      reject(
        request.error ??
          new Error('Не удалось получить курсор синхронизации'),
      )
    }
  })
}
