
import {
  getPendingSyncEvents,
  markSyncEventProcessed,
  type StoredSyncEvent,
} from '../../../services/storage/sync-events'

export type SyncEventHandler = (
  event: StoredSyncEvent,
) => Promise<void>

export type SyncEventHandlers = Record<
  string,
  SyncEventHandler | undefined
>

interface ProcessSyncEventsOptions {
  userId: string
  deviceId: string
  handlers: SyncEventHandlers
}

const processingTasks = new Map<string, Promise<number>>()

async function processQueue({
  userId,
  deviceId,
  handlers,
}: ProcessSyncEventsOptions): Promise<number> {
  const events = await getPendingSyncEvents(userId, deviceId)

  let processedCount = 0

  for (const event of events) {
    const handler = handlers[event.type]

    // Неизвестные события остаются в очереди,
    // но не блокируют обработку других поддерживаемых типов.
    if (!handler) {
      continue
    }

    // При ошибке обработка остановится.
    // Событие останется необработанным.
    await handler(event)

    await markSyncEventProcessed(
      userId,
      deviceId,
      event.seq,
    )

    processedCount += 1
  }

  return processedCount
}

export function processPendingSyncEvents(
  options: ProcessSyncEventsOptions,
): Promise<number> {
  const identityKey = `${options.userId}:${options.deviceId}`

  const existingTask = processingTasks.get(identityKey)

  if (existingTask) {
    return existingTask
  }

  const task = processQueue(options).finally(() => {
    processingTasks.delete(identityKey)
  })

  processingTasks.set(identityKey, task)

  return task
}
