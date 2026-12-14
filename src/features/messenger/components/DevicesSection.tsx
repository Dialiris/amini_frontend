
import { useCallback, useEffect, useState } from 'react'

import { getDevices, revokeDevice } from '../../auth/api/devices'
import type { Device } from '../../auth/types/device'

import './DevicesSection.css'

function formatDeviceDate(timestamp: number | null): string {
  if (!timestamp) {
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
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const loadDevices = useCallback(async () => {
    setIsLoading(true)
    setError(null)

    try {
      const response = await getDevices()
      setDevices(response.items.filter((device) => !device.revoked_at))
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

    getDevices()
      .then((response) => {
        if (isMounted) {
          setDevices(
            response.items.filter((device) => !device.revoked_at),
          )
        }
      })
      .catch((err: unknown) => {
        if (isMounted) {
          setError(
            err instanceof Error
              ? err.message
              : 'Не удалось загрузить список устройств',
          )
        }
      })
      .finally(() => {
        if (isMounted) {
          setIsLoading(false)
        }
      })

    return () => {
      isMounted = false
    }
  }, [])

  async function handleRevoke(device: Device) {
    if (device.current) {
      return
    }

    const confirmed = window.confirm(
      `Удалить устройство «${device.name}»? Оно больше не сможет использовать этот аккаунт.`,
    )

    if (!confirmed) {
      return
    }

    setDeletingId(device.device_id)
    setError(null)

    try {
      await revokeDevice(device.device_id)
      await loadDevices()
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Не удалось удалить устройство',
      )
    } finally {
      setDeletingId(null)
    }
  }

  return (
    <section className="devices-section">
      <div className="devices-section__header">
        <h3>Мои устройства</h3>

        <button
          type="button"
          className="devices-section__refresh"
          onClick={() => void loadDevices()}
          disabled={isLoading}
        >
          Обновить
        </button>
      </div>

      {isLoading ? (
        <p className="devices-section__message">
          Загружаем устройства...
        </p>
      ) : error && devices.length === 0 ? (
        <p className="devices-section__error">{error}</p>
      ) : devices.length === 0 ? (
        <p className="devices-section__message">
          Зарегистрированных устройств нет.
        </p>
      ) : (
        <div className="devices-section__list">
          {devices.map((device) => (
            <article
              className="devices-section__item"
              key={device.device_id}
            >
              <div className="devices-section__info">
                <div className="devices-section__name">
                  <strong>{device.name || 'Неизвестное устройство'}</strong>

                  {device.current && (
                    <span className="devices-section__current">
                      Текущее
                    </span>
                  )}
                </div>

                <span>
                  Создано: {formatDeviceDate(device.created_at)}
                </span>

                <span>
                  Последняя активность:{' '}
                  {formatDeviceDate(device.last_seen_at)}
                </span>
              </div>

              {!device.current && (
                <button
                  type="button"
                  className="devices-section__delete"
                  onClick={() => void handleRevoke(device)}
                  disabled={deletingId !== null}
                >
                  {deletingId === device.device_id
                    ? 'Удаление...'
                    : 'Удалить'}
                </button>
              )}
            </article>
          ))}
        </div>
      )}

      {error && devices.length > 0 && (
        <p className="devices-section__error">{error}</p>
      )}
    </section>
  )
}

export default DevicesSection
