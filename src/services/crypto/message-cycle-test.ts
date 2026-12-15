
import {
  generateMessageKey,
  generateMessageIv,
  encryptAesGcm,
  decryptAesGcm,
} from './aes'

import {
  encryptAesKey,
  decryptAesKey,
} from './rsa'

import { generateRsaKeyPair } from './key-generation'
import { createMessageAad } from './aad'

function toArrayBuffer(data: Uint8Array): ArrayBuffer {
  return Uint8Array.from(data).buffer as ArrayBuffer
}

function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  return (
    a.length === b.length &&
    a.every((byte, index) => byte === b[index])
  )
}

export async function testFullMessageCryptoCycle(): Promise<void> {
  const originalText = 'Привет, Amini! 👋'

  // 1. Подготавливаем текст в формате backend
  const plaintext = new TextEncoder().encode(
    JSON.stringify({
      v: 1,
      kind: 'text',
      text: originalText,
    }),
  )

  // 2. Формируем AAD
  const aad = createMessageAad({
    chatId:
      '90b3f6e0fe9888c051f30305c43f6b8ab04e99944980f8715cc9f6e6b7fe9503',
    clientMsgId:
      'cccccccc-cccc-4ccc-8ccc-ccccccccccc0',
    senderDeviceId:
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  })

  // 3. Генерируем AES-ключ и IV
  const messageKey = await generateMessageKey()
  const iv = generateMessageIv()

  // 4. Шифруем текст через AES-GCM
  const encryptedData = await encryptAesGcm(
    messageKey.cryptoKey,
    plaintext,
    iv,
    aad,
  )

  // 5. Генерируем тестовую пару RSA
  const recipientKeyPair = await generateRsaKeyPair()

  // 6. Упаковываем AES-ключ через RSA-OAEP
  const encryptedAesKey = await encryptAesKey(
    messageKey.rawKey,
    recipientKeyPair.publicKey,
  )

  // 7. Получатель восстанавливает AES-ключ
  const recoveredAesKey = await decryptAesKey(
    encryptedAesKey,
    recipientKeyPair.privateKey,
  )

  // 8. Импортируем восстановленный AES-ключ
  const recoveredCryptoKey = await crypto.subtle.importKey(
    'raw',
    toArrayBuffer(recoveredAesKey),
    { name: 'AES-GCM' },
    false,
    ['decrypt'],
  )

  // 9. Расшифровываем сообщение
  const decryptedData = await decryptAesGcm(
    recoveredCryptoKey,
    encryptedData,
    iv,
    aad,
  )

  const decryptedJson = new TextDecoder().decode(decryptedData)
  const decryptedMessage = JSON.parse(decryptedJson) as {
    v: number
    kind: string
    text: string
  }

  const aesKeyPassed = bytesEqual(
    messageKey.rawKey,
    recoveredAesKey,
  )

  const messagePassed =
    decryptedMessage.v === 1 &&
    decryptedMessage.kind === 'text' &&
    decryptedMessage.text === originalText

  // 10. Проверяем, что неверный AAD не позволяет расшифровать сообщение
  const wrongAad = createMessageAad({
    chatId:
      '90b3f6e0fe9888c051f30305c43f6b8ab04e99944980f8715cc9f6e6b7fe9503',
    clientMsgId:
      'dddddddd-dddd-4ddd-8ddd-ddddddddddd0',
    senderDeviceId:
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  })

  let wrongAadRejected = false

  try {
    await decryptAesGcm(
      recoveredCryptoKey,
      encryptedData,
      iv,
      wrongAad,
    )
  } catch {
    wrongAadRejected = true
  }

  console.log(
    'AES key recovery through RSA-OAEP:',
    aesKeyPassed ? 'PASS' : 'FAIL',
  )

  console.log(
    'Full message encryption/decryption:',
    messagePassed ? 'PASS' : 'FAIL',
  )

  console.log(
    'Wrong AAD rejection:',
    wrongAadRejected ? 'PASS' : 'FAIL',
  )

  console.log('Original message:', originalText)
  console.log('Decrypted message:', decryptedMessage.text)

  if (!aesKeyPassed || !messagePassed || !wrongAadRejected) {
    throw new Error('Полный криптографический цикл не пройден')
  }
}
