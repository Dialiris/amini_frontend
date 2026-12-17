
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
        'Резервная копия этого устройства уже существует. Заменить её локально сохранённой копией?',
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

  async function handleLogout() {
    try {
      await logout()
      navigate('/login', { replace: true })
    } catch (error) {
      console.error('Не удалось выйти из аккаунта:', error)
    }
  }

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
            disabled={isLoadingBackups}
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
              disabled={isUploading}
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

                    <small>
                      ID: {backup.device_id}
                    </small>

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
                    disabled={deletingDeviceId === backup.device_id}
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
