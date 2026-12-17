
import { useCallback, useEffect, useState } from 'react'
import type { Device } from '../../auth/types/device'
import {
  getDevices,
  renameDevice,
  revokeDevice,
} from '../../auth/api/devices'
import { clearSession } from '../../auth/model/session'

import './DevicesSection.css'

function formatDeviceDate(timestamp: number | null): string {
  if (timestamp === null) {
    return 'Нет данных'
  }

  const milliseconds =
    timestamp < 1_000_000_000_000 ? timestamp * 1000 : timestamp

  return new Date(milliseconds).toLocaleString('ru-RU', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function DevicesSection() {
  const [devices, setDevices] = useState<Device[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [actionDeviceId, setActionDeviceId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const loadDevices = useCallback(async () => {
    setIsLoading(true)
    setError(null)

    try {
      const response = await getDevices()

      setDevices(
        response.items.filter((device) => device.revoked_at === null),
      )
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Не удалось загрузить список устройств',
      )
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    let isMounted = true

    async function initializeDevices() {
      try {
        const response = await getDevices()

        if (isMounted) {
          setDevices(
            response.items.filter(
              (device) => device.revoked_at === null,
            ),
          )
        }
      } catch (err) {
        if (isMounted) {
          setError(
            err instanceof Error
              ? err.message
              : 'Не удалось загрузить список устройств',
          )
        }
      } finally {
        if (isMounted) {
          setIsLoading(false)
        }
      }
    }

    void initializeDevices()

    return () => {
      isMounted = false
    }
  }, [])

  async function handleRename(device: Device) {
    const enteredName = window.prompt(
      'Введите новое название устройства:',
      device.name,
    )

    if (enteredName === null) {
      return
    }

    const newName = enteredName.trim()

    if (newName === device.name) {
      return
    }

    if (!newName || Array.from(newName).length > 128) {
      setError('Название должно содержать от 1 до 128 символов')
      return
    }

    setActionDeviceId(device.device_id)
    setError(null)

    try {
      const updatedDevice = await renameDevice(
        device.device_id,
        newName,
      )

      setDevices((current) =>
        current.map((item) =>
          item.device_id === updatedDevice.device_id
            ? updatedDevice
            : item,
        ),
      )
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Не удалось переименовать устройство',
      )
    } finally {
      setActionDeviceId(null)
    }
  }

  async function handleRevoke(device: Device) {
    const confirmed = window.confirm(
      device.current
        ? 'Отозвать текущее устройство? Вы выйдете из аккаунта на этом устройстве.'
        : `Отозвать устройство «${device.name}»? Оно потеряет доступ к аккаунту.`,
    )

    if (!confirmed) {
      return
    }

    setActionDeviceId(device.device_id)
    setError(null)

    try {
      await revokeDevice(device.device_id)

      if (device.current) {
        clearSession()
        window.location.assign('/login')
        return
      }

      setDevices((current) =>
        current.filter(
          (item) => item.device_id !== device.device_id,
        ),
      )
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Не удалось отозвать устройство',
      )
    } finally {
      setActionDeviceId(null)
    }
  }

  return (
    <section className="devices-section">
      <div className="devices-section__header">
        <div>
          <h3>Мои устройства</h3>
          <p className="devices-section__description">
            Устройства, на которых выполнен вход в аккаунт.
          </p>
        </div>

        <button
          type="button"
          className="devices-section__refresh"
          onClick={() => void loadDevices()}
          disabled={isLoading || actionDeviceId !== null}
        >
          Обновить
        </button>
      </div>

      {error && (
        <p className="devices-section__error" role="alert">
          {error}
        </p>
      )}

      {isLoading ? (
        <p className="devices-section__message">
          Загружаем устройства...
        </p>
      ) : devices.length === 0 ? (
        <p className="devices-section__message">
          Зарегистрированных устройств нет.
        </p>
      ) : (
        <div className="devices-section__list">
          {devices.map((device) => {
            const isBusy = actionDeviceId === device.device_id

            return (
              <article
                className="devices-section__item"
                key={device.device_id}
              >
                <div className="devices-section__info">
                  <div className="devices-section__name">
                    <strong>
                      {device.name || 'Неизвестное устройство'}
                    </strong>

                    {device.current && (
                      <span className="devices-section__current">
                        Текущее
                      </span>
                    )}
                  </div>

                  <span>
                    Добавлено: {formatDeviceDate(device.created_at)}
                  </span>

                  <span>
                    Последняя активность:{' '}
                    {formatDeviceDate(device.last_seen_at)}
                  </span>

                  {device.fingerprint && (
                    <span className="devices-section__fingerprint">
                      Отпечаток ключа: {device.fingerprint}
                    </span>
                  )}
                </div>

                <div className="devices-section__actions">
                  <button
                    type="button"
                    className="devices-section__rename"
                    onClick={() => void handleRename(device)}
                    disabled={actionDeviceId !== null}
                  >
                    Переименовать
                  </button>

                  <button
                    type="button"
                    className="devices-section__delete"
                    onClick={() => void handleRevoke(device)}
                    disabled={actionDeviceId !== null}
                  >
                    {isBusy ? 'Обработка...' : 'Отозвать'}
                  </button>
                </div>
              </article>
            )
          })}
        </div>
      )}
    </section>
  )
}

export default DevicesSection
