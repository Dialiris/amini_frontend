
import { useEffect, useRef, useState } from 'react'

import { getCurrentSession } from '../../auth/model/session'
import {
  searchLocalMessages,
  type LocalMessageSearchResult,
} from '../api/search-local-messages'

import './LocalMessageSearch.css'

interface LocalMessageSearchProps {
  chatId: string
  senderNames: Record<string, string>
  onClose: () => void
  onSelectMessage: (messageId: string) => void
}

function formatMessageDate(timestamp: number): string {
  return new Date(timestamp).toLocaleString('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function LocalMessageSearch({
  chatId,
  senderNames,
  onClose,
  onSelectMessage,
}: LocalMessageSearchProps) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<LocalMessageSearchResult[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState('')

  const requestId = useRef(0)

  const session = getCurrentSession()
  const userId = session?.user?.id ?? null
  const deviceId = session?.deviceId ?? null

  useEffect(() => {
    const currentRequestId = ++requestId.current
    const normalizedQuery = query.trim()

    if (!normalizedQuery || !userId || !deviceId) {
      void Promise.resolve().then(() => {
        if (currentRequestId === requestId.current) {
          setResults([])
          setIsLoading(false)
          setError('')
        }
      })

      return () => {
        requestId.current += 1
      }
    }

    const currentUserId = userId
    const currentDeviceId = deviceId

    async function runSearch() {
      setIsLoading(true)
      setError('')

      try {
        const foundMessages = await searchLocalMessages({
          userId: currentUserId,
          deviceId: currentDeviceId,
          chatId,
          query: normalizedQuery,
          limit: 100,
        })

        if (currentRequestId === requestId.current) {
          setResults(foundMessages)
        }
      } catch (searchError) {
        if (currentRequestId === requestId.current) {
          setResults([])
          setError(
            searchError instanceof Error
              ? searchError.message
              : 'Не удалось выполнить локальный поиск',
          )
        }
      } finally {
        if (currentRequestId === requestId.current) {
          setIsLoading(false)
        }
      }
    }

    void Promise.resolve().then(runSearch)

    return () => {
      requestId.current += 1
    }
  }, [query, chatId, userId, deviceId])

  return (
    <section className="local-message-search">
      <header className="local-message-search__header">
        <h2>Поиск по чату</h2>

        <button
          type="button"
          className="local-message-search__close"
          onClick={onClose}
          aria-label="Закрыть поиск"
          title="Закрыть поиск"
        >
          ×
        </button>
      </header>

      <div className="local-message-search__body">
        <label
          className="local-message-search__label"
          htmlFor="local-message-search-input"
        >
          Сообщения и файлы
        </label>

        <input
          id="local-message-search-input"
          className="local-message-search__input"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Введите текст..."
          autoComplete="off"
          autoFocus
        />

        {!query.trim() ? (
          <p className="local-message-search__notice">
            Введите слово или фразу для поиска в этом чате.
          </p>
        ) : !userId || !deviceId ? (
          <p className="local-message-search__notice local-message-search__notice--error">
            Не удалось определить текущую сессию.
          </p>
        ) : isLoading ? (
          <p className="local-message-search__notice">
            Ищем в локальной истории...
          </p>
        ) : error ? (
          <p
            className="local-message-search__notice local-message-search__notice--error"
            role="alert"
          >
            {error}
          </p>
        ) : results.length === 0 ? (
          <p className="local-message-search__notice">
            Совпадений не найдено.
          </p>
        ) : (
          <>
            <p className="local-message-search__count">
              Найдено: {results.length}
              {results.length === 100
                ? ' (показаны первые 100)'
                : ''}
            </p>

            <div className="local-message-search__results">
              {results.map((result) => (
                <button
                  key={result.messageId}
                  type="button"
                  className="local-message-search__result"
                  onClick={() => onSelectMessage(result.messageId)}
                >
                  <span className="local-message-search__result-header">
                    <span className="local-message-search__result-type">
                      {result.matchedIn === 'file'
                        ? 'Файл'
                        : 'Сообщение'}
                    </span>

                    <time className="local-message-search__date">
                      {formatMessageDate(result.createdAt)}
                    </time>
                  </span>

                  <span className="local-message-search__text">
                    {result.text}
                  </span>

                  <span className="local-message-search__sender">
                    Отправитель: {senderNames[result.senderId] ?? 'Участник чата'}
                  </span>
                </button>
              ))}
            </div>
          </>
        )}
      </div>
    </section>
  )
}

export default LocalMessageSearch
