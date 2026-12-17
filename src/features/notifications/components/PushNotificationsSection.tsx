
import { useEffect, useState } from 'react'

import { getPushConfig } from '../api/push'
import {
  disableWebPush,
  enableWebPush,
  isPushLocallyEnabled,
} from '../services/web-push'

import './PushNotificationsSection.css'

function PushNotificationsSection() {
  const [isLoading, setIsLoading] = useState(true)
  const [isUpdating, setIsUpdating] = useState(false)
  const [serverEnabled, setServerEnabled] = useState(false)
  const [pushEnabled, setPushEnabled] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  useEffect(() => {
    let active = true

    async function loadStatus() {
      try {
        const [config, locallyEnabled] = await Promise.all([
          getPushConfig(),
          isPushLocallyEnabled(),
        ])

        if (!active) return

        setServerEnabled(config.enabled && Boolean(config.vapid_public_key))
        setPushEnabled(locallyEnabled)
      } catch (loadError) {
        if (!active) return

        setError(
          loadError instanceof Error
            ? loadError.message
            : 'Не удалось проверить настройки уведомлений',
        )
      } finally {
        if (active) {
          setIsLoading(false)
        }
      }
    }

    void loadStatus()

    return () => {
      active = false
    }
  }, [])

  async function handleEnable() {
    setIsUpdating(true)
    setError('')
    setMessage('')

    try {
      await enableWebPush()
      setPushEnabled(true)
      setMessage('Уведомления успешно включены для этого устройства.')
    } catch (enableError) {
      setError(
        enableError instanceof Error
          ? enableError.message
          : 'Не удалось включить уведомления',
      )
    } finally {
      setIsUpdating(false)
    }
  }

  async function handleDisable() {
    setIsUpdating(true)
    setError('')
    setMessage('')

    try {
      await disableWebPush()
      setPushEnabled(false)
      setMessage('Уведомления отключены для этого устройства.')
    } catch (disableError) {
      setError(
        disableError instanceof Error
          ? disableError.message
          : 'Не удалось отключить уведомления',
      )
    } finally {
      setIsUpdating(false)
    }
  }

  return (
    <section className="settings-page__section push-settings">
      <h2>Уведомления</h2>

      <p className="settings-page__section-description">
        Push-уведомления о новых сообщениях на этом устройстве.
        Текст сообщений и содержимое переписки в уведомления не передаются.
      </p>

      {isLoading ? (
        <p className="settings-page__empty">
          Проверяем доступность уведомлений…
        </p>
      ) : !serverEnabled ? (
        <p className="settings-page__empty">
          Web Push сейчас отключён на сервере. Включить уведомления
          пока невозможно.
        </p>
      ) : (
        <div className="push-settings__control">
          <div className="push-settings__status">
            <strong>
              {pushEnabled
                ? 'Уведомления включены'
                : 'Уведомления отключены'}
            </strong>
            <span>
              {pushEnabled
                ? 'Это устройство подписано на push-уведомления.'
                : 'Разреши уведомления, чтобы получать оповещения о новых сообщениях.'}
            </span>
          </div>

          <button
            type="button"
            className={
              pushEnabled
                ? 'settings-page__logout push-settings__button push-settings__button--secondary'
                : 'settings-page__primary push-settings__button'
            }
            onClick={() =>
              void (pushEnabled ? handleDisable() : handleEnable())
            }
            disabled={isUpdating}
          >
            {isUpdating
              ? 'Сохранение…'
              : pushEnabled
                ? 'Отключить'
                : 'Включить уведомления'}
          </button>
        </div>
      )}

      {error && (
        <p className="settings-page__feedback settings-page__feedback--error">
          {error}
        </p>
      )}

      {message && (
        <p className="settings-page__feedback settings-page__feedback--success">
          {message}
        </p>
      )}

      <p className="settings-page__hint">
        Подписка хранится отдельно для каждого устройства. Отключение
        уведомлений здесь не меняет настройки уведомлений в других чатах
        и на других устройствах.
      </p>
    </section>
  )
}

export default PushNotificationsSection
