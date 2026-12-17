
import PushNotificationsSection from '../../features/notifications/components/PushNotificationsSection'
import AccountDataSection from '../../features/privacy/components/AccountDataSection'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'

import { useAuth } from '../../app/providers/auth-context'
import {
  getAccessToken,
  getCurrentSession,
} from '../../features/auth/model/session'

import {
  deleteDeviceKeyBackup,
  getKeyBackups,
  uploadDeviceKeyBackup,
  type KeyBackup,
} from '../../features/messenger/api/key-backup'

import {
  restoreHistoryFromBackup,
  type HistoryRecoveryProgress,
  type HistoryRecoveryResult,
} from '../../features/messenger/api/restore-history'

import { getCryptoKeyPair } from '../../services/crypto/key-storage'

import './SettingsPage.css'

function formatBackupDate(timestamp: number): string {
  if (!Number.isFinite(timestamp) || timestamp <= 0) {
    return 'Дата неизвестна'
  }

  return new Intl.DateTimeFormat('ru-RU', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(timestamp))
}

function getRecoveryPhaseLabel(
  phase: HistoryRecoveryProgress['phase'],
): string {
  switch (phase) {
    case 'preparing':
      return 'Проверка резервной копии и ключей…'
    case 'transferring':
      return 'Перенос ключей сообщений…'
    case 'refreshing':
      return 'Обновление истории чатов…'
    case 'completed':
      return 'Восстановление завершено'
  }
}

function SettingsPage() {
  const navigate = useNavigate()
  const { logout } = useAuth()

  const session = getCurrentSession()
  const user = session?.user
  const username = user?.username ?? 'Не указано'

  const [backups, setBackups] = useState<KeyBackup[]>([])
  const [isLoadingBackups, setIsLoadingBackups] = useState(true)
  const [isUploading, setIsUploading] = useState(false)
  const [deletingDeviceId, setDeletingDeviceId] = useState<string | null>(
    null,
  )

  const [backupError, setBackupError] = useState<string | null>(null)
  const [backupMessage, setBackupMessage] = useState<string | null>(null)
  const [hasLocalBackup, setHasLocalBackup] = useState(false)

  const [selectedSourceDeviceId, setSelectedSourceDeviceId] = useState('')
  const [recoveryPassphrase, setRecoveryPassphrase] = useState('')
  const [isRestoring, setIsRestoring] = useState(false)
  const [recoveryError, setRecoveryError] = useState<string | null>(null)
  const [recoveryResult, setRecoveryResult] =
    useState<HistoryRecoveryResult | null>(null)
  const [recoveryProgress, setRecoveryProgress] =
    useState<HistoryRecoveryProgress | null>(null)

  const loadBackups = useCallback(async () => {
    const token = getAccessToken()

    setBackupMessage(null)
    setBackupError(null)

    if (!token) {
      setBackupError('Сессия завершена. Войдите в аккаунт заново.')
      setIsLoadingBackups(false)
      return
    }

    setIsLoadingBackups(true)

    try {
      const items = await getKeyBackups(token)
      setBackups(items)
    } catch (error) {
      setBackupError(
        error instanceof Error
          ? error.message
          : 'Не удалось загрузить резервные копии',
      )
    } finally {
      setIsLoadingBackups(false)
    }
  }, [])

  useEffect(() => {
    let cancelled = false

    void Promise.resolve().then(() => {
      if (!cancelled) {
        return loadBackups()
      }
    })

    return () => {
      cancelled = true
    }
  }, [loadBackups])

  useEffect(() => {
    let cancelled = false

    async function checkLocalBackup() {
      if (!user?.id || !session?.deviceId) {
        return
      }

      try {
        const storedKeys = await getCryptoKeyPair(
          user.id,
          session.deviceId,
        )

        if (!cancelled) {
          setHasLocalBackup(Boolean(storedKeys?.backupBlob))
        }
      } catch {
        if (!cancelled) {
          setHasLocalBackup(false)
        }
      }
    }

    void checkLocalBackup()

    return () => {
      cancelled = true
    }
  }, [user?.id, session?.deviceId])

  async function handleUploadBackup() {
    if (!user?.id || !session?.deviceId) {
      setBackupError('Не удалось определить текущее устройство')
      return
    }

    const token = getAccessToken()

    if (!token) {
      setBackupError('Сессия завершена. Войдите в аккаунт заново.')
      return
    }

    const existingBackup = backups.find(
      (backup) => backup.device_id === session.deviceId,
    )

    if (
      existingBackup &&
      !window.confirm(
        'Резервная копия этого устройства уже существует. ' +
          'Заменить её локально сохранённой копией?',
      )
    ) {
      return
    }

    setIsUploading(true)
    setBackupError(null)
    setBackupMessage(null)

    try {
      const storedKeys = await getCryptoKeyPair(
        user.id,
        session.deviceId,
      )

      if (!storedKeys?.backupBlob) {
        throw new Error(
          'На этом устройстве нет локальной резервной копии. ' +
            'Неизвлекаемый приватный ключ нельзя экспортировать повторно.',
        )
      }

      await uploadDeviceKeyBackup(
        token,
        session.deviceId,
        storedKeys.backupBlob,
      )

      await loadBackups()
      setBackupMessage('Резервная копия успешно загружена.')
    } catch (error) {
      setBackupError(
        error instanceof Error
          ? error.message
          : 'Не удалось загрузить резервную копию',
      )
    } finally {
      setIsUploading(false)
    }
  }

  async function handleDeleteBackup(deviceId: string) {
    if (
      !window.confirm(
        'Удалить резервную копию этого устройства с сервера? ' +
          'Локальные ключи устройства не будут затронуты.',
      )
    ) {
      return
    }

    const token = getAccessToken()

    if (!token) {
      setBackupError('Сессия завершена. Войдите в аккаунт заново.')
      return
    }

    setDeletingDeviceId(deviceId)
    setBackupError(null)
    setBackupMessage(null)

    try {
      await deleteDeviceKeyBackup(token, deviceId)

      setBackups((current) =>
        current.filter((backup) => backup.device_id !== deviceId),
      )

      if (selectedSourceDeviceId === deviceId) {
        setSelectedSourceDeviceId('')
      }

      setBackupMessage('Резервная копия удалена с сервера.')
    } catch (error) {
      setBackupError(
        error instanceof Error
          ? error.message
          : 'Не удалось удалить резервную копию',
      )
    } finally {
      setDeletingDeviceId(null)
    }
  }

  async function handleRestoreHistory() {
    if (!selectedSourceDeviceId) {
      setRecoveryError(
        'Выберите устройство, из резервной копии которого нужно восстановить историю.',
      )
      return
    }

    if (!recoveryPassphrase) {
      setRecoveryError('Введите парольную фразу резервной копии.')
      return
    }

    const selectedBackup = backups.find(
      (backup) => backup.device_id === selectedSourceDeviceId,
    )

    if (!selectedBackup) {
      setRecoveryError(
        'Выбранная резервная копия больше недоступна. Обновите список.',
      )
      return
    }

    setIsRestoring(true)
    setRecoveryError(null)
    setRecoveryResult(null)
    setRecoveryProgress(null)

    try {
      const result = await restoreHistoryFromBackup(
        selectedBackup.device_id,
        selectedBackup.encrypted_blob,
        recoveryPassphrase,
        setRecoveryProgress,
      )

      setRecoveryResult(result)
      setRecoveryPassphrase('')
    } catch (error) {
      setRecoveryError(
        error instanceof Error
          ? error.message
          : 'Не удалось восстановить историю сообщений',
      )
    } finally {
      setIsRestoring(false)
    }
  }

  async function handleLogout() {
    try {
      await logout()
      navigate('/login', { replace: true })
    } catch (error) {
      console.error('Не удалось выйти из аккаунта:', error)
    }
  }

  const availableRecoveryBackups = backups.filter(
    (backup) => backup.device_id !== session?.deviceId,
  )

  return (
    <main className="settings-page">
      <header className="settings-page__header">
        <button
          type="button"
          className="settings-page__back"
          onClick={() => navigate('/messenger')}
        >
          ← Назад
        </button>

        <h1>Настройки</h1>
        <p>Управление аккаунтом и безопасностью.</p>
      </header>

      <section className="settings-page__section">
        <h2>Аккаунт</h2>

        <div className="settings-page__item">
          <div>
            <h3>Имя пользователя</h3>
            <p>{username}</p>
          </div>
        </div>
      </section>

      <section className="settings-page__section">
        <h2>Безопасность</h2>

        <button
          type="button"
          className="settings-page__item settings-page__button"
          onClick={() => navigate('/devices')}
        >
          <span>
            <strong>Устройства</strong>
            <small>
              Просмотр активных устройств и управление сессиями
            </small>
          </span>
          <span aria-hidden="true">→</span>
        </button>
      </section>

      <PushNotificationsSection />

      <section className="settings-page__section settings-page__backups">
        <div className="settings-page__backups-heading">
          <div>
            <h2>Резервные копии ключей</h2>
            <p>
              Зашифрованные копии приватных ключей. Сервер не имеет
              возможности прочитать их содержимое.
            </p>
          </div>

          <button
            type="button"
            className="settings-page__refresh"
            onClick={() => void loadBackups()}
            disabled={isLoadingBackups || isRestoring}
            title="Обновить список"
            aria-label="Обновить список резервных копий"
          >
            ↻
          </button>
        </div>

        {hasLocalBackup && (
          <div className="settings-page__local-backup">
            <div>
              <strong>Локальная копия найдена</strong>
              <small>
                На этом устройстве сохранена зашифрованная копия.
              </small>
            </div>

            <button
              type="button"
              className="settings-page__primary"
              onClick={() => void handleUploadBackup()}
              disabled={isUploading || isRestoring}
            >
              {isUploading ? 'Загрузка…' : 'Загрузить на сервер'}
            </button>
          </div>
        )}

        {backupError && (
          <p className="settings-page__feedback settings-page__feedback--error">
            {backupError}
          </p>
        )}

        {backupMessage && (
          <p className="settings-page__feedback settings-page__feedback--success">
            {backupMessage}
          </p>
        )}

        {isLoadingBackups ? (
          <p className="settings-page__empty">
            Загружаем резервные копии…
          </p>
        ) : backups.length === 0 ? (
          <p className="settings-page__empty">
            Резервных копий на сервере пока нет.
          </p>
        ) : (
          <div className="settings-page__backup-list">
            {backups.map((backup) => {
              const isCurrent = backup.device_id === session?.deviceId

              return (
                <article
                  className="settings-page__backup"
                  key={backup.device_id}
                >
                  <div className="settings-page__backup-info">
                    <strong>
                      {isCurrent
                        ? 'Текущее устройство'
                        : 'Другое устройство'}
                    </strong>

                    <small>ID: {backup.device_id}</small>

                    <small>
                      Обновлена: {formatBackupDate(backup.updated_at)}
                    </small>
                  </div>

                  <button
                    type="button"
                    className="settings-page__delete"
                    onClick={() =>
                      void handleDeleteBackup(backup.device_id)
                    }
                    disabled={
                      deletingDeviceId === backup.device_id ||
                      isRestoring
                    }
                  >
                    {deletingDeviceId === backup.device_id
                      ? 'Удаление…'
                      : 'Удалить'}
                  </button>
                </article>
              )
            })}
          </div>
        )}

        <p className="settings-page__hint">
          Удаление серверной копии не удаляет ключи на устройстве.
          Не удаляйте единственную копию, если она может понадобиться
          для восстановления.
        </p>
      </section>

      <section className="settings-page__section settings-page__recovery">
        <h2>Восстановление истории</h2>

        <p className="settings-page__section-description">
          Переносит ключи старых сообщений с другого вашего устройства
          на текущее. Для этого нужна резервная копия исходного устройства
          и её отдельная парольная фраза.
        </p>

        {availableRecoveryBackups.length === 0 ? (
          <p className="settings-page__empty">
            Нет резервных копий других устройств. Сначала загрузите
            резервную копию на исходном устройстве.
          </p>
        ) : (
          <>
            <label className="settings-page__field">
              <span>Исходное устройство</span>
              <select
                value={selectedSourceDeviceId}
                onChange={(event) => {
                  setSelectedSourceDeviceId(event.target.value)
                  setRecoveryError(null)
                  setRecoveryResult(null)
                }}
                disabled={isRestoring}
              >
                <option value="">Выберите устройство</option>

                {availableRecoveryBackups.map((backup) => (
                  <option
                    key={backup.device_id}
                    value={backup.device_id}
                  >
                    {backup.device_id} — {formatBackupDate(backup.updated_at)}
                  </option>
                ))}
              </select>
            </label>

            <label className="settings-page__field">
              <span>Парольная фраза резервной копии</span>
              <input
                type="password"
                value={recoveryPassphrase}
                onChange={(event) => {
                  setRecoveryPassphrase(event.target.value)
                  setRecoveryError(null)
                }}
                placeholder="Введите парольную фразу"
                autoComplete="off"
                disabled={isRestoring}
              />
              <small>
                Это пароль резервной копии, а не пароль входа в аккаунт.
                Он обрабатывается только на этом устройстве.
              </small>
            </label>

            <button
              type="button"
              className="settings-page__primary settings-page__restore-button"
              onClick={() => void handleRestoreHistory()}
              disabled={
                isRestoring ||
                isLoadingBackups ||
                !selectedSourceDeviceId ||
                !recoveryPassphrase
              }
            >
              {isRestoring ? 'Восстановление…' : 'Восстановить историю'}
            </button>
          </>
        )}

        {recoveryError && (
          <p className="settings-page__feedback settings-page__feedback--error">
            {recoveryError}
          </p>
        )}

        {recoveryProgress && (
          <div className="settings-page__recovery-progress" aria-live="polite">
            <strong>
              {getRecoveryPhaseLabel(recoveryProgress.phase)}
            </strong>

            <div className="settings-page__recovery-stats">
              <span>Проверено: {recoveryProgress.processed}</span>
              <span>Перенесено: {recoveryProgress.restored}</span>
              <span>Пропущено: {recoveryProgress.skipped}</span>
            </div>
          </div>
        )}

        {recoveryResult && (
          <div className="settings-page__recovery-result">
            <strong>Результат восстановления</strong>

            <p>Проверено сообщений: {recoveryResult.processed}</p>
            <p>Перенесено ключей: {recoveryResult.restored}</p>
            <p>Обновлено чатов: {recoveryResult.refreshedChats}</p>

            {recoveryResult.skipped > 0 && (
              <p>
                Не удалось обработать: {recoveryResult.skipped}.
                Повторите восстановление после проверки исходной копии.
              </p>
            )}

            {recoveryResult.missingFromHistory > 0 && (
              <p>
                Не найдены в обновлённой истории:{' '}
                {recoveryResult.missingFromHistory}.
              </p>
            )}

            {recoveryResult.skipped === 0 &&
              recoveryResult.missingFromHistory === 0 && (
                <p>История обновлена. Можно возвращаться к чатам.</p>
              )}
          </div>
        )}

        <p className="settings-page__hint">
          Закрытые ключи и парольная фраза не отправляются на сервер.
          Перенос не меняет исходные сообщения и не восстанавливает
          переписку, для которой в резервной копии нет подходящего ключа.
        </p>
      </section>

      <AccountDataSection />

      <section className="settings-page__section">
        <h2>Сессия</h2>

        <button
          type="button"
          className="settings-page__logout"
          onClick={() => void handleLogout()}
        >
          Выйти из аккаунта
        </button>
      </section>
    </main>
  )
}

export default SettingsPage
