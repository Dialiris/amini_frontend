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
import { createEncryptedKeyBackup } from '../../../services/crypto/key-backup-crypto'
import { uploadDeviceKeyBackup } from './key-backup'

interface DeviceKeySetupOptions {
  userId: string
  deviceId: string
  accessToken: string
}

async function requestBackupPassphrase(): Promise<string | null> {
  const shouldCreateBackup = window.confirm(
    'Создать зашифрованную резервную копию ключа устройства?\n\n' +
      'Она позволит восстановить доступ к старой истории на новом устройстве. ' +
      'Для этого понадобится отдельная парольная фраза. ' +
      'Не забудьте её: восстановить её через сервер невозможно.',
  )

  if (!shouldCreateBackup) {
    return null
  }

  while (true) {
    const passphrase = window.prompt(
      'Придумайте парольную фразу резервной копии (не менее 12 символов). ' +
        'Не используйте пароль от аккаунта.',
    )

    if (passphrase === null) {
      return null
    }

    if (passphrase.length < 12) {
      window.alert('Парольная фраза должна содержать не менее 12 символов.')
      continue
    }

    const confirmation = window.prompt(
      'Повторите парольную фразу резервной копии.',
    )

    if (confirmation === null) {
      return null
    }

    if (passphrase !== confirmation) {
      window.alert('Парольные фразы не совпадают. Попробуйте ещё раз.')
      continue
    }

    return passphrase
  }
}

export async function setupDeviceEncryption({
  userId,
  deviceId,
  accessToken,
}: DeviceKeySetupOptions): Promise<void> {
  if (!userId || !deviceId || !accessToken) {
    throw new Error('Недостаточно данных для настройки шифрования')
  }

  const currentDevice = await getCurrentDevice(
    accessToken,
    deviceId,
  )

  if (currentDevice.user_id !== userId) {
    throw new Error('Сервер вернул устройство другого пользователя')
  }

  let storedKeys = await getCryptoKeyPair(userId, deviceId)

  if (!storedKeys && currentDevice.pubkey) {
    throw new Error(
      'На сервере уже есть публичный ключ, но локальный приватный ключ не найден. ' +
        'Нельзя создавать новую пару автоматически.',
    )
  }

  if (!storedKeys) {
    const passphrase = await requestBackupPassphrase()
    const shouldCreateBackup = passphrase !== null

    // Для создания резервной копии временно генерируем экспортируемую пару.
    // После экспорта PKCS#8 импортируем закрытый ключ обратно как неизвлекаемый.
    const generatedKeyPair = await generateRsaKeyPair(
      shouldCreateBackup,
    )

    let keyPair = generatedKeyPair
    let backupBlob: string | undefined

    if (passphrase !== null) {
      const publicKeyBase64 = await exportPublicKey(
        generatedKeyPair.publicKey,
      )

      const fingerprint = await calculateKeyFingerprint(
        generatedKeyPair.publicKey,
      )

      backupBlob = await createEncryptedKeyBackup(
        generatedKeyPair,
        userId,
        deviceId,
        fingerprint,
        passphrase,
      )

      const pkcs8 = await crypto.subtle.exportKey(
        'pkcs8',
        generatedKeyPair.privateKey,
      )

      const nonExtractablePrivateKey = await crypto.subtle.importKey(
        'pkcs8',
        pkcs8,
        {
          name: 'RSA-OAEP',
          hash: 'SHA-256',
        },
        false,
        ['decrypt'],
      )

      keyPair = {
        publicKey: generatedKeyPair.publicKey,
        privateKey: nonExtractablePrivateKey,
      }

      // Проверяем, что публичный ключ соответствует импортированному
      // неизвлекаемому приватному ключу.
      await validateRsaKeyPair(
        keyPair.publicKey,
        keyPair.privateKey,
      )

      if (!publicKeyBase64 || !backupBlob) {
        throw new Error('Не удалось подготовить резервную копию ключа')
      }
    }

    try {
      await saveCryptoKeyPair(
        userId,
        deviceId,
        keyPair,
        backupBlob,
      )
    } catch (error) {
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

  await validateRsaKeyPair(
    storedKeys.publicKey,
    storedKeys.privateKey,
  )

  const publicKey = await exportPublicKey(storedKeys.publicKey)

  const fingerprint = await calculateKeyFingerprint(
    storedKeys.publicKey,
  )

  await publishDevicePublicKey(
    accessToken,
    deviceId,
    publicKey,
    fingerprint,
  )

  // Если загрузка не удалась, зашифрованная копия остаётся
  // в IndexedDB и может быть отправлена при следующем подключении.
  if (storedKeys.backupBlob) {
    try {
      await uploadDeviceKeyBackup(
        accessToken,
        deviceId,
        storedKeys.backupBlob,
      )
    } catch (error) {
      console.error(
        'Не удалось загрузить резервную копию ключа:',
        error,
      )

      window.dispatchEvent(
        new CustomEvent('amini:key-backup-error', {
          detail: error,
        }),
      )
    }
  }
}