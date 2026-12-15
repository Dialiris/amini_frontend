import {
  checkTrustedFingerprint,
  type FingerprintStatus,
} from '../../../services/crypto/trusted-keys'
import { apiClient } from '../../../services/api/http-client'
import { API_ENDPOINTS } from '../../../services/api/endpoints'
import { calculateKeyFingerprint } from '../../../services/crypto/fingerprint'

export interface UserDeviceKey {
  device_id: string
  pubkey: string
  fingerprint: string
  trustStatus: FingerprintStatus
}

interface UserKeysResponse {
  user_id: string
  devices: UserDeviceKey[]
}

function base64ToArrayBuffer(value: string): ArrayBuffer {
  const binary = atob(value)

  const bytes = Uint8Array.from(
    binary,
    (character) => character.charCodeAt(0),
  )

  return bytes.buffer as ArrayBuffer
}

export async function importRsaPublicKey(
  publicKeyBase64: string,
): Promise<CryptoKey> {
  if (!globalThis.crypto?.subtle) {
    throw new Error('Web Crypto API недоступен')
  }

  const key = await crypto.subtle.importKey(
    'spki',
    base64ToArrayBuffer(publicKeyBase64),
    {
      name: 'RSA-OAEP',
      hash: 'SHA-256',
    },
    true,
    ['encrypt'],
  )

  if (key.algorithm.name !== 'RSA-OAEP') {
    throw new Error('Сервер вернул ключ другого алгоритма')
  }

  return key
}


export async function getUserDeviceKeys(
  accessToken: string,
  userId: string,
): Promise<UserDeviceKey[]> {
  if (!accessToken || !userId) {
    throw new Error('Не указан токен или ID пользователя')
  }

  const response = await apiClient.get<UserKeysResponse>(
    API_ENDPOINTS.users.keys(userId),
    { accessToken },
  )

  if (
    !response ||
    response.user_id !== userId ||
    !Array.isArray(response.devices)
  ) {
    throw new Error('Некорректный ответ сервера с ключами пользователя')
  }

  const deviceIds = new Set<string>()
  const verifiedDevices: UserDeviceKey[] = []

  for (const device of response.devices) {
    if (
      !device.device_id ||
      !device.pubkey ||
      !/^[0-9a-f]{64}$/.test(device.fingerprint)
    ) {
      throw new Error('Сервер вернул некорректные данные устройства')
    }

    if (deviceIds.has(device.device_id)) {
      throw new Error('Сервер вернул повторяющийся ID устройства')
    }

    deviceIds.add(device.device_id)

    const publicKey = await importRsaPublicKey(device.pubkey)

    const calculatedFingerprint =
      await calculateKeyFingerprint(publicKey)

    if (calculatedFingerprint !== device.fingerprint) {
      throw new Error(
        `Fingerprint публичного ключа устройства ${device.device_id} не совпадает`,
      )
    }

    const trustStatus = await checkTrustedFingerprint(
      userId,
      device.device_id,
      device.fingerprint,
    )

    verifiedDevices.push({
      ...device,
      trustStatus,
    })
  }

  return verifiedDevices
}

