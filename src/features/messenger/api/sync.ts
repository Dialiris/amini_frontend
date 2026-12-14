
import { apiClient } from '../../../services/api/http-client'
import { API_ENDPOINTS } from '../../../services/api/endpoints'
import {
  getStoredSyncCursor,
  saveSyncBatch,
} from '../../../services/storage/sync-events'

export interface SyncEvent {
  seq: number
  type: string
  payload: unknown
}

export interface SyncResponse {
  events: SyncEvent[]
  last_seq: number
  has_more: boolean
}

interface SyncOptions {
  sinceSeq?: number
  limit?: number
  accessToken: string
}

export interface SyncResult {
  events: SyncEvent[]
  lastSeq: number
}

export async function syncEvents({
  sinceSeq = 0,
  limit = 200,
  accessToken,
}: SyncOptions): Promise<SyncResponse> {
  const params = new URLSearchParams({
    since_seq: String(sinceSeq),
    limit: String(limit),
  })

  return apiClient.get<SyncResponse>(
    `${API_ENDPOINTS.sync}?${params.toString()}`,
    { accessToken },
  )
}

interface StoredSyncOptions {
  userId: string
  deviceId: string
  accessToken: string
  limit?: number
}

function validateSyncResponse(
  response: SyncResponse,
  currentSeq: number,
): void {
  if (
    !response ||
    !Number.isSafeInteger(response.last_seq) ||
    response.last_seq < currentSeq ||
    typeof response.has_more !== 'boolean' ||
    !Array.isArray(response.events)
  ) {
    throw new Error('Сервер вернул некорректный ответ синхронизации')
  }

  for (const event of response.events) {
    if (
      !event ||
      !Number.isSafeInteger(event.seq) ||
      event.seq <= currentSeq ||
      event.seq > response.last_seq ||
      typeof event.type !== 'string' ||
      event.type.length === 0 ||
      !Object.prototype.hasOwnProperty.call(event, 'payload')
    ) {
      throw new Error('Сервер вернул некорректное событие синхронизации')
    }
  }

  if (
    response.has_more &&
    response.last_seq <= currentSeq
  ) {
    throw new Error('Синхронизация остановлена: курсор не продвинулся')
  }
}

export async function syncAndStoreAllEvents({
  userId,
  deviceId,
  accessToken,
  limit = 200,
}: StoredSyncOptions): Promise<SyncResult> {
  if (!Number.isInteger(limit) || limit < 1 || limit > 500) {
    throw new Error('Некорректный размер страницы синхронизации')
  }

  const allEvents: SyncEvent[] = []
  let currentSeq = await getStoredSyncCursor(userId, deviceId)

  while (true) {
    const response = await syncEvents({
      sinceSeq: currentSeq,
      limit,
      accessToken,
    })

    validateSyncResponse(response, currentSeq)

    await saveSyncBatch(
      userId,
      deviceId,
      response.events,
      response.last_seq,
    )

    allEvents.push(...response.events)

    if (!response.has_more) {
      return {
        events: allEvents,
        lastSeq: response.last_seq,
      }
    }

    currentSeq = response.last_seq
  }
}
