
import { openDatabase } from '../../../services/storage/indexed-db'
import type { StoredMessage } from './message-storage'

export interface LocalMessageSearchResult {
  messageId: string
  chatId: string
  senderId: string
  createdAt: number
  seq: number
  type: StoredMessage['type']
  text: string
  matchedIn: 'text' | 'file'
}

interface SearchLocalMessagesOptions {
  userId: string
  deviceId: string
  chatId: string
  query: string
  limit?: number
}

function normalizeSearchValue(value: string): string {
  return value.normalize('NFKC').toLocaleLowerCase().trim()
}

function createSnippet(
  value: string,
  query: string,
  contextLength = 60,
): string {
  const normalizedValue = normalizeSearchValue(value)
  const index = normalizedValue.indexOf(query)

  if (index === -1 || value.length <= contextLength * 2 + query.length) {
    return value
  }

  const start = Math.max(0, index - contextLength)
  const end = Math.min(
    value.length,
    index + query.length + contextLength,
  )

  return [
    start > 0 ? '…' : '',
    value.slice(start, end),
    end < value.length ? '…' : '',
  ].join('')
}

export async function searchLocalMessages({
  userId,
  deviceId,
  chatId,
  query,
  limit = 100,
}: SearchLocalMessagesOptions): Promise<LocalMessageSearchResult[]> {
  const normalizedQuery = normalizeSearchValue(query)

  if (!userId || !deviceId || !chatId || !normalizedQuery) {
    return []
  }

  const database = await openDatabase()

  const storedMessages = await new Promise<StoredMessage[]>(
    (resolve, reject) => {
      const transaction = database.transaction('messages', 'readonly')
      const request = transaction.objectStore('messages').getAll()

      request.onsuccess = () => {
        resolve(request.result as StoredMessage[])
      }

      request.onerror = () => {
        reject(
          request.error ??
            new Error('Не удалось прочитать локальные сообщения'),
        )
      }

      transaction.onerror = () => {
        reject(
          transaction.error ??
            new Error('Не удалось выполнить поиск по сообщениям'),
        )
      }
    },
  )

  const results: LocalMessageSearchResult[] = []

  for (const message of storedMessages) {
    if (
      message.userId !== userId ||
      message.deviceId !== deviceId ||
      message.chat_id !== chatId ||
      message.decryptionStatus !== 'decrypted'
    ) {
      continue
    }

    if (message.decryptedText) {
      const normalizedText = normalizeSearchValue(message.decryptedText)

      if (normalizedText.includes(normalizedQuery)) {
        results.push({
          messageId: message.id,
          chatId: message.chat_id,
          senderId: message.sender_id,
          createdAt: message.created_at,
          seq: message.seq,
          type: message.type,
          text: createSnippet(
            message.decryptedText,
            normalizedQuery,
          ),
          matchedIn: 'text',
        })

        continue
      }
    }

    const fileName = message.decryptedFile?.name

    if (
      message.type === 'file' &&
      fileName &&
      normalizeSearchValue(fileName).includes(normalizedQuery)
    ) {
      results.push({
        messageId: message.id,
        chatId: message.chat_id,
        senderId: message.sender_id,
        createdAt: message.created_at,
        seq: message.seq,
        type: message.type,
        text: fileName,
        matchedIn: 'file',
      })
    }
  }

  const safeLimit = Math.max(1, Math.min(limit, 500))

  return results
    .sort((first, second) =>
      second.createdAt - first.createdAt ||
      second.seq - first.seq,
    )
    .slice(0, safeLimit)
}
