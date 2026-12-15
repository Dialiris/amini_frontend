import { apiClient } from '../../../services/api/http-client'
import { API_ENDPOINTS } from '../../../services/api/endpoints'

export interface DeviceInfo {
  device_id: string
  user_id: string
  name: string
  pubkey: string
  fingerprint: string
  current: boolean
  revoked_at: number | null
}

interface DevicesResponse {
  items: DeviceInfo[]
}

export async function getDevices(
  accessToken: string,
): Promise<DeviceInfo[]> {
  const response = await apiClient.get<DevicesResponse>(
    API_ENDPOINTS.devices.list,
    { accessToken },
  )

  if (!response || !Array.isArray(response.items)) {
    throw new Error('Некорректный ответ сервера со списком устройств')
  }

  return response.items
}

export async function getCurrentDevice(
  accessToken: string,
  expectedDeviceId: string,
): Promise<DeviceInfo> {
  const devices = await getDevices(accessToken)

  const currentDevices = devices.filter(
    (device) => device.current,
  )

  if (currentDevices.length !== 1) {
    throw new Error(
      'Не удалось однозначно определить текущее устройство',
    )
  }

  const currentDevice = currentDevices[0]

  if (currentDevice.device_id !== expectedDeviceId) {
    throw new Error(
      'Идентификатор устройства не совпадает с текущей сессией',
    )
  }

  if (currentDevice.revoked_at !== null) {
    throw new Error('Текущее устройство отозвано')
  }

  return currentDevice
}

interface PublishKeyResponse {
  device_id: string
  fingerprint: string
}

export async function publishDevicePublicKey(
  accessToken: string,
  deviceId: string,
  publicKey: string,
  fingerprint: string,
): Promise<void> {
  if (!publicKey || !/^[0-9a-f]{64}$/.test(fingerprint)) {
    throw new Error('Некорректный публичный ключ или отпечаток')
  }

  const currentDevice = await getCurrentDevice(
    accessToken,
    deviceId,
  )

  // Ключ уже опубликован: проверяем его, но не публикуем повторно.
  if (currentDevice.pubkey) {
    if (
      currentDevice.pubkey !== publicKey ||
      currentDevice.fingerprint !== fingerprint
    ) {
      throw new Error(
        'Опубликованный ключ устройства отличается от локального. Публикация остановлена.',
      )
    }

    return
  }

  if (currentDevice.fingerprint) {
    throw new Error(
      'Сервер вернул отпечаток без публичного ключа',
    )
  }

  const response = await apiClient.post<PublishKeyResponse>(
    API_ENDPOINTS.devices.publishKey,
    { pubkey: publicKey },
    { accessToken },
  )

  if (response.device_id !== deviceId) {
    throw new Error(
      'Сервер опубликовал ключ для другого устройства',
    )
  }

  if (response.fingerprint !== fingerprint) {
    throw new Error(
      'Отпечаток ключа от сервера не совпадает с локальным',
    )
  }
}