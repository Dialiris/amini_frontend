
import { API_CONFIG } from '../api/config'
import { openDatabase } from './indexed-db'
import { generateRsaKeyPair } from '../crypto/key-generation'
import {
  saveCryptoKeyPair,
  getCryptoKeyPair,
} from '../crypto/key-storage'
import {
  checkTrustedFingerprint,
  confirmTrustedFingerprintChange,
} from '../crypto/trusted-keys'

function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  return (
    a.length === b.length &&
    a.every((byte, index) => byte === b[index])
  )
}

async function cleanupTestRecords(
  cryptoKey: string,
  trustedKey: string,
): Promise<void> {
  const database = await openDatabase()

  return new Promise((resolve, reject) => {
    const transaction = database.transaction(
      ['crypto-keys', 'trusted-keys'],
      'readwrite',
    )

    transaction.objectStore('crypto-keys').delete(cryptoKey)
    transaction.objectStore('trusted-keys').delete(trustedKey)

    transaction.oncomplete = () => resolve()

    transaction.onerror = () => {
      reject(transaction.error ?? new Error('Ошибка очистки тестовых записей'))
    }

    transaction.onabort = () => {
      reject(transaction.error ?? new Error('Очистка тестовых записей отменена'))
    }
  })
}

export async function testIndexedDbCryptoStorage(): Promise<void> {
  const userId = `storage-test-${crypto.randomUUID()}`
  const deviceId = `storage-test-${crypto.randomUUID()}`

  const cryptoKeyId =
    `${API_CONFIG.baseUrl}:${userId}:${deviceId}`

  const trustedKeyId = JSON.stringify([
    API_CONFIG.baseUrl,
    userId,
    deviceId,
  ])

  const firstFingerprint = 'a'.repeat(64)
  const changedFingerprint = 'b'.repeat(64)

  try {
    // 1. Генерируем тестовую пару RSA-ключей
    const generatedKeyPair = await generateRsaKeyPair()

    // 2. Сохраняем пару в IndexedDB
    await saveCryptoKeyPair(userId, deviceId, generatedKeyPair)

    // 3. Получаем пару обратно
    const storedKeyPair = await getCryptoKeyPair(userId, deviceId)

    if (!storedKeyPair) {
      throw new Error('Ключевая пара не найдена после сохранения')
    }

    const keyStoragePassed =
      storedKeyPair.publicKey.type === 'public' &&
      storedKeyPair.privateKey.type === 'private' &&
      storedKeyPair.privateKey.extractable === false &&
      storedKeyPair.publicKey.algorithm.name === 'RSA-OAEP' &&
      storedKeyPair.privateKey.algorithm.name === 'RSA-OAEP'

    // 4. Проверяем, что сохранённые ключи действительно работают
    const challenge = crypto.getRandomValues(new Uint8Array(32))

    const encrypted = await crypto.subtle.encrypt(
      { name: 'RSA-OAEP' },
      storedKeyPair.publicKey,
      challenge,
    )

    const decrypted = await crypto.subtle.decrypt(
      { name: 'RSA-OAEP' },
      storedKeyPair.privateKey,
      encrypted,
    )

    const keyUsabilityPassed = bytesEqual(
      challenge,
      new Uint8Array(decrypted),
    )

    // 5. Проверяем первое сохранение fingerprint
    const firstContact = await checkTrustedFingerprint(
      userId,
      deviceId,
      firstFingerprint,
    )

    // 6. Проверяем повторное обращение с тем же fingerprint
    const unchanged = await checkTrustedFingerprint(
      userId,
      deviceId,
      firstFingerprint,
    )

    // 7. Проверяем, что новый fingerprint не принимается автоматически
    const changed = await checkTrustedFingerprint(
      userId,
      deviceId,
      changedFingerprint,
    )

    // 8. Подтверждаем изменение явно
    await confirmTrustedFingerprintChange(
      userId,
      deviceId,
      changedFingerprint,
    )

    // 9. Проверяем, что новый fingerprint теперь сохранён
    const afterConfirmation = await checkTrustedFingerprint(
      userId,
      deviceId,
      changedFingerprint,
    )

    const trustedKeysPassed =
      firstContact === 'first-contact' &&
      unchanged === 'unchanged' &&
      changed === 'changed' &&
      afterConfirmation === 'unchanged'

    console.log(
      'IndexedDB RSA key storage:',
      keyStoragePassed ? 'PASS' : 'FAIL',
    )

    console.log(
      'Stored RSA keys usability:',
      keyUsabilityPassed ? 'PASS' : 'FAIL',
    )

    console.log(
      'Trusted fingerprints:',
      trustedKeysPassed ? 'PASS' : 'FAIL',
    )

    console.log('First contact:', firstContact)
    console.log('Unchanged fingerprint:', unchanged)
    console.log('Changed fingerprint:', changed)
    console.log('After confirmation:', afterConfirmation)

    if (!keyStoragePassed || !keyUsabilityPassed || !trustedKeysPassed) {
      throw new Error('Проверка IndexedDB не пройдена')
    }
  } finally {
    // Удаляем только созданные этим тестом записи
    await cleanupTestRecords(cryptoKeyId, trustedKeyId)
  }
}
