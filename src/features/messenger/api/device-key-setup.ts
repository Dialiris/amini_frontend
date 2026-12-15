
import { generateRsaKeyPair } from '../../../services/crypto/key-generation'
import { exportPublicKey } from '../../../services/crypto/public-key'
import { calculateKeyFingerprint } from '../../../services/crypto/fingerprint'
import {
  getCryptoKeyPair,
  saveCryptoKeyPair,
} from '../../../services/crypto/key-storage'
import {
  getCurrentDevice,
  publishDevicePublicKey,
} from './devices'
import { validateRsaKeyPair } from '../../../services/crypto/key-pair-validation'

interface DeviceKeySetupOptions {
  userId: string
  deviceId: string
  accessToken: string
}

export async function setupDeviceEncryption({
  userId,
  deviceId,
  accessToken,
}: DeviceKeySetupOptions): Promise<void> {
  if (!userId || !deviceId || !accessToken) {
    throw new Error('Недостаточно данных для настройки шифрования')
  }

  // Сначала проверяем устройство на сервере.
  const currentDevice = await getCurrentDevice(
    accessToken,
    deviceId,
  )

  if (currentDevice.user_id !== userId) {
    throw new Error('Сервер вернул устройство другого пользователя')
  }

  // Ищем локальную пару ключей.
  let storedKeys = await getCryptoKeyPair(userId, deviceId)

  // Если сервер уже хранит публичный ключ, но локального
  // приватного ключа нет — новую пару создавать нельзя.
  if (!storedKeys && currentDevice.pubkey) {
    throw new Error(
      'На сервере уже есть публичный ключ, но локальный приватный ключ не найден. Нельзя создавать новую пару автоматически.',
    )
  }

  // Если ключей нет ни локально, ни на сервере — создаём пару.
  if (!storedKeys) {
    const keyPair = await generateRsaKeyPair()

    try {
        await saveCryptoKeyPair(userId, deviceId, keyPair)
    } catch (error) {
        // Возможно, другая параллельная операция
        // уже успела сохранить ключи.
        storedKeys = await getCryptoKeyPair(userId, deviceId)

        if (!storedKeys) {
        throw error
        }
    }

    if (!storedKeys) {
        storedKeys = await getCryptoKeyPair(userId, deviceId)
    }
  }

  if (!storedKeys) {
    throw new Error('Не удалось получить сохранённую пару RSA-ключей')
  }

  if (
    storedKeys.userId !== userId ||
    storedKeys.deviceId !== deviceId
  ) {
    throw new Error('Сохранённые ключи принадлежат другому устройству')
  }

  // Проверяем, что публичный и приватный ключи — одна пара.
  await validateRsaKeyPair(
    storedKeys.publicKey,
    storedKeys.privateKey,
  )
  
  const publicKey = await exportPublicKey(storedKeys.publicKey)
  const fingerprint = await calculateKeyFingerprint(
    storedKeys.publicKey,
  )

  // Публикуем ключ или проверяем совпадение с опубликованным.
  await publishDevicePublicKey(
    accessToken,
    deviceId,
    publicKey,
    fingerprint,
  )
}
