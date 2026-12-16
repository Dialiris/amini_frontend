
import { getChatHistory } from './get-chat-history'
import { processIncomingMessage } from './process-incoming-message'

interface LoadChatHistoryOptions {
  chatId: string
  before?: string
  limit?: number
}

export interface LoadChatHistoryResult {
  nextCursor: string
  hasMore: boolean
  loadedCount: number
}

export async function loadChatHistoryPage({
  chatId,
  before,
  limit = 50,
}: LoadChatHistoryOptions): Promise<LoadChatHistoryResult> {
  const history = await getChatHistory({
    chatId,
    before,
    limit,
  })

  let loadedCount = 0

  for (const message of history.items) {
    await processIncomingMessage(message, { notify: false })
    loadedCount += 1
  }

  return {
    nextCursor: history.next_cursor,
    hasMore: history.next_cursor !== '',
    loadedCount,
  }
}
