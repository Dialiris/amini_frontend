
import { getAccessToken, getCurrentSession } from '../../auth/model/session'

import {
  getHistoryRecoveryPage,
  postHistoryRecoveryKeys,
  type HistoryRecoveryItem,
  type RecoveredMessageKey,
} from './history-recovery'

import { getChatHistory } from './get-chat-history'
import { processIncomingMessage } from './process-incoming-message'
import { decryptMessage } from './decrypt-message'

import { getCryptoKeyPair } from '../../../services/crypto/key-storage'
import {
  decryptAesKey,
  encryptAesKey,
} from '../../../services/crypto/rsa'
import { calculateKeyFingerprint } from '../../../services/crypto/fingerprint'
import { decryptKeyBackup } from '../../../services/crypto/key-backup-crypto'

const RECOVERY_PAGE_SIZE = 100
const MAX_RECOVERY_PASSES = 2

export interface HistoryRecoveryProgress {
  phase: 'preparing' | 'transferring' | 'refreshing' | 'completed'
  processed: number
  restored: number
  skipped: number
}

export interface HistoryRecoveryResult {
  processed: number
  restored: number
  skipped: number
  refreshedChats: number
  missingFromHistory: number
}

interface RecoveryPassResult {
  failedMessageIds: Set<string>
  lastError: Error | null
}

function equalBytes(first: Uint8Array, second: Uint8Array): boolean {
  if (first.length !== second.length) {
    return false
  }

  return first.every((value, index) => value === second[index])
}

function toBase64(bytes: Uint8Array): string {
  let binary = ''

  for (const byte of bytes) {
    binary += String.fromCharCode(byte)
  }

  return btoa(binary)
}

function fromBase64(value: string): Uint8Array {
  return Uint8Array.from(atob(value), (character) =>
    character.charCodeAt(0),
  )
}

function createMessageForValidation(
  item: HistoryRecoveryItem,
  userId: string,
): Parameters<typeof decryptMessage>[0] {
  return {
    id: item.message_id,
    chat_id: item.chat_id,
    sender_id: userId,
    sender_device_id: item.sender_device_id,
    client_msg_id: item.client_msg_id,
    seq: item.seq,
    type: item.type,
    data: item.data,
    iv: item.iv,
    key: item.key,
    mentions: [],
    created_at: 0,
    available: true,
  }
}

async function getValidatedSourceMessageKey(
  item: HistoryRecoveryItem,
  sourcePrivateKeys: CryptoKey[],
  userId: string,
): Promise<Uint8Array> {
  const message = createMessageForValidation(item, userId)
  const encryptedKey = fromBase64(item.key)

  for (const privateKey of sourcePrivateKeys) {
    try {
      // Проверяем RSA-конверт, AES-GCM, AAD и формат содержимого.
      const result = await decryptMessage(message, privateKey)

      // Не переносим ключ, если формат сообщения не удалось проверить.
      if (result.status !== 'decrypted') {
        continue
      }

      const rawKey = await decryptAesKey(
        encryptedKey,
        privateKey,
      )

      if (rawKey.length !== 32) {
        continue
      }

      return rawKey
    } catch {
      // Проверяем следующую сохранённую версию ключа A1.
    }
  }

  throw new Error(
    `Не удалось проверить сообщение ${item.message_id} ключами источника`,
  )
}

async function submitRecoveryBatch(
  accessToken: string,
  sourceDeviceId: string,
  targetFingerprint: string,
  keys: RecoveredMessageKey[],
): Promise<void> {
  try {
    await postHistoryRecoveryKeys(
      accessToken,
      sourceDeviceId,
      targetFingerprint,
      keys,
    )
  } catch (firstError) {
    // При потере ответа повторяем тот же пакет с теми же байтами.
    // Нельзя генерировать новые RSA-OAEP конверты для повторного запроса.
    try {
      await postHistoryRecoveryKeys(
        accessToken,
        sourceDeviceId,
        targetFingerprint,
        keys,
      )
    } catch {
      throw firstError
    }
  }
}

async function transferRecoveryPass(options: {
  accessToken: string
  sourceDeviceId: string
  targetDeviceId: string
  targetFingerprint: string
  userId: string
  sourcePrivateKeys: CryptoKey[]
  targetPublicKey: CryptoKey
  targetPrivateKey: CryptoKey
  recoveredByChat: Map<string, Set<string>>
  restoredMessageIds: Set<string>
  processedMessageIds: Set<string>
  onProgress?: (progress: HistoryRecoveryProgress) => void
}): Promise<RecoveryPassResult> {
  const {
    accessToken,
    sourceDeviceId,
    targetDeviceId,
    targetFingerprint,
    userId,
    sourcePrivateKeys,
    targetPublicKey,
    targetPrivateKey,
    recoveredByChat,
    restoredMessageIds,
    processedMessageIds,
    onProgress,
  } = options

  const failedMessageIds = new Set<string>()
  let lastError: Error | null = null
  let afterSeq = 0

  while (true) {
    const page = await getHistoryRecoveryPage(
      accessToken,
      sourceDeviceId,
      afterSeq,
      RECOVERY_PAGE_SIZE,
    )

    if (
      page.target_device_id !== targetDeviceId ||
      page.target_fingerprint !== targetFingerprint
    ) {
      throw new Error(
        'Серверная пара ключей не совпадает с текущим устройством. ' +
          'Проверьте публикацию публичного ключа A2.',
      )
    }

    const preparedKeys: RecoveredMessageKey[] = []
    const preparedChatIds = new Map<string, string>()

    for (const item of page.items) {
      processedMessageIds.add(item.message_id)

      try {
        const rawMessageKey = await getValidatedSourceMessageKey(
          item,
          sourcePrivateKeys,
          userId,
        )

        const targetEnvelope = await encryptAesKey(
          rawMessageKey,
          targetPublicKey,
        )

        // Проверяем, что A2 открывает новый конверт и получает
        // в точности тот же AES-ключ.
        const verifiedKey = await decryptAesKey(
          targetEnvelope,
          targetPrivateKey,
        )

        if (!equalBytes(rawMessageKey, verifiedKey)) {
          throw new Error('Не пройдена проверка нового конверта')
        }

        preparedKeys.push({
          message_id: item.message_id,
          key: toBase64(targetEnvelope),
        })

        preparedChatIds.set(item.message_id, item.chat_id)
      } catch (error) {
        failedMessageIds.add(item.message_id)
        lastError =
          error instanceof Error
            ? error
            : new Error('Не удалось проверить ключ сообщения')
      }
    }

    if (preparedKeys.length > 0) {
      await submitRecoveryBatch(
        accessToken,
        sourceDeviceId,
        targetFingerprint,
        preparedKeys,
      )

      // Считаем ключ перенесённым только после подтверждения сервера.
      for (const item of preparedKeys) {
        restoredMessageIds.add(item.message_id)

        const chatId = preparedChatIds.get(item.message_id)

        if (chatId) {
          const chatMessages =
            recoveredByChat.get(chatId) ?? new Set<string>()

          chatMessages.add(item.message_id)
          recoveredByChat.set(chatId, chatMessages)
        }
      }
    }

    onProgress?.({
      phase: 'transferring',
      processed: processedMessageIds.size,
      restored: restoredMessageIds.size,
      skipped: failedMessageIds.size,
    })

    if (!page.has_more) {
      break
    }

    if (page.last_seq <= afterSeq) {
      throw new Error(
        'Восстановление остановлено: курсор истории не продвигается',
      )
    }

    afterSeq = page.last_seq
  }

  return {
    failedMessageIds,
    lastError,
  }
}

async function refreshRecoveredChatHistory(
  chatId: string,
  expectedMessageIds: Set<string>,
): Promise<number> {
  const foundMessageIds = new Set<string>()
  let before: string | undefined

  while (true) {
    const history = await getChatHistory({
      chatId,
      before,
      limit: 200,
    })

    for (const message of history.items) {
      await processIncomingMessage(message, { notify: false })

      if (
        expectedMessageIds.has(message.id) &&
        message.available === true
      ) {
        foundMessageIds.add(message.id)
      }
    }

    if (
      foundMessageIds.size === expectedMessageIds.size ||
      history.next_cursor === ''
    ) {
      break
    }

    if (history.next_cursor === before) {
      throw new Error('Сервер вернул повторяющийся курсор истории')
    }

    before = history.next_cursor
  }

  return foundMessageIds.size
}

export async function restoreHistoryFromBackup(
  sourceDeviceId: string,
  encryptedBackup: string,
  passphrase: string,
  onProgress?: (progress: HistoryRecoveryProgress) => void,
): Promise<HistoryRecoveryResult> {
  const session = getCurrentSession()
  const accessToken = getAccessToken()

  if (!session?.user?.id || !session.deviceId || !accessToken) {
    throw new Error('Не удалось определить текущую сессию')
  }

  if (sourceDeviceId === session.deviceId) {
    throw new Error(
      'Нельзя восстанавливать историю с текущего устройства',
    )
  }

  if (!encryptedBackup || !passphrase) {
    throw new Error(
      'Укажите резервную копию и парольную фразу',
    )
  }

  const userId = session.user.id
  const targetDeviceId = session.deviceId

  onProgress?.({
    phase: 'preparing',
    processed: 0,
    restored: 0,
    skipped: 0,
  })

  const targetKeyPair = await getCryptoKeyPair(
    userId,
    targetDeviceId,
  )

  if (!targetKeyPair) {
    throw new Error(
      'На текущем устройстве не найдена пара RSA-ключей',
    )
  }

  const targetFingerprint = await calculateKeyFingerprint(
    targetKeyPair.publicKey,
  )

  const sourceKeys = await decryptKeyBackup(
    encryptedBackup,
    userId,
    sourceDeviceId,
    passphrase,
  )

  if (sourceKeys.length === 0) {
    throw new Error(
      'В резервной копии не найдено закрытых ключей',
    )
  }

  const sourcePrivateKeys = sourceKeys.map(
    (item) => item.privateKey,
  )

  const recoveredByChat = new Map<string, Set<string>>()
  const restoredMessageIds = new Set<string>()
  const processedMessageIds = new Set<string>()

  let finalFailedMessageIds = new Set<string>()
  let finalError: Error | null = null

  try {
    for (
      let attempt = 0;
      attempt < MAX_RECOVERY_PASSES;
      attempt += 1
    ) {
      const pass = await transferRecoveryPass({
        accessToken,
        sourceDeviceId,
        targetDeviceId,
        targetFingerprint,
        userId,
        sourcePrivateKeys,
        targetPublicKey: targetKeyPair.publicKey,
        targetPrivateKey: targetKeyPair.privateKey,
        recoveredByChat,
        restoredMessageIds,
        processedMessageIds,
        onProgress,
      })

      finalFailedMessageIds = pass.failedMessageIds
      finalError = pass.lastError

      if (finalFailedMessageIds.size === 0) {
        break
      }

      onProgress?.({
        phase: 'transferring',
        processed: processedMessageIds.size,
        restored: restoredMessageIds.size,
        skipped: finalFailedMessageIds.size,
      })
    }

    onProgress?.({
      phase: 'refreshing',
      processed: processedMessageIds.size,
      restored: restoredMessageIds.size,
      skipped: finalFailedMessageIds.size,
    })

    let refreshedChats = 0
    let missingFromHistory = 0

    for (const [chatId, expectedIds] of recoveredByChat) {
      const found = await refreshRecoveredChatHistory(
        chatId,
        expectedIds,
      )

      refreshedChats += 1
      missingFromHistory += expectedIds.size - found
    }

    if (finalFailedMessageIds.size > 0) {
      const reason = finalError?.message
        ? ` Последняя ошибка: ${finalError.message}`
        : ''

      throw new Error(
        `Не удалось перенести ${finalFailedMessageIds.size} сообщений ` +
          'даже после повторной попытки. Успешно перенесённые ключи ' +
          'сохранены на сервере; можно запустить восстановление ещё раз.' +
          reason,
      )
    }

    const result: HistoryRecoveryResult = {
      processed: processedMessageIds.size,
      restored: restoredMessageIds.size,
      skipped: 0,
      refreshedChats,
      missingFromHistory,
    }

    onProgress?.({
      phase: 'completed',
      processed: result.processed,
      restored: result.restored,
      skipped: 0,
    })

    return result
  } finally {
    // Убираем ссылки на временно импортированные ключи источника.
    sourcePrivateKeys.length = 0
    sourceKeys.length = 0
  }
}
