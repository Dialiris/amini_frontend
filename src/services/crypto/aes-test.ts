import { createMessageAad } from './aad'
import {
  encryptAesGcm,
  decryptAesGcm,
} from './aes'

const VECTOR = {
  plaintext: '{"v":1,"kind":"text","text":"Привет, Amini! 👋"}',
  aad: '90b3f6e0fe9888c051f30305c43f6b8ab04e99944980f8715cc9f6e6b7fe9503:cccccccc-cccc-4ccc-8ccc-ccccccccccc0:aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  aesKey: 'AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8=',
  iv: 'oKGio6Slpqeoqaqr',
  encryptedData: 'nToKD3/6Lp0JDOm3JUDiqhXULTK+lTYJ5HoEvF176tBSpv8vHfLm7N2wJIlkE+2QZju21/NbOANNIYHCoiGQsuUU0tLFEE9w',
}

function base64ToBytes(value: string): Uint8Array {
  const binary = atob(value)

  return Uint8Array.from(
    binary,
    (character) => character.charCodeAt(0),
  )
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = ''

  for (const byte of bytes) {
    binary += String.fromCharCode(byte)
  }

  return btoa(binary)
}

function toArrayBuffer(data: Uint8Array): ArrayBuffer {
  return Uint8Array.from(data).buffer as ArrayBuffer
}

export async function testAesGcmVector(): Promise<void> {
  const rawKey = base64ToBytes(VECTOR.aesKey)
  const iv = base64ToBytes(VECTOR.iv)
const aad = createMessageAad({
  chatId:
    '90b3f6e0fe9888c051f30305c43f6b8ab04e99944980f8715cc9f6e6b7fe9503',
  clientMsgId:
    'cccccccc-cccc-4ccc-8ccc-ccccccccccc0',
  senderDeviceId:
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
})

const expectedAad = new TextEncoder().encode(VECTOR.aad)

const aadPassed =
  aad.length === 138 &&
  aad.length === expectedAad.length &&
  aad.every((byte, index) => byte === expectedAad[index])

  const plaintext = new TextEncoder().encode(VECTOR.plaintext)

  const key = await crypto.subtle.importKey(
    'raw',
    toArrayBuffer(rawKey),
    { name: 'AES-GCM' },
    false,
    ['encrypt', 'decrypt'],
  )
  console.log('AAD generation:', aadPassed ? 'PASS' : 'FAIL')

    if (!aadPassed) {
    throw new Error('AAD не совпадает с backend-вектором')
    }

  // Проверяем шифрование.
  const encrypted = await encryptAesGcm(
    key,
    plaintext,
    iv,
    aad,
  )

  const actualBase64 = bytesToBase64(encrypted)

  const encryptionPassed =
    actualBase64 === VECTOR.encryptedData

  // Проверяем расшифрование серверного шифртекста.
  const decrypted = await decryptAesGcm(
    key,
    base64ToBytes(VECTOR.encryptedData),
    iv,
    aad,
  )

  const decryptedText = new TextDecoder().decode(decrypted)

  const decryptionPassed =
    decryptedText === VECTOR.plaintext

  console.log('AES-GCM encryption:', encryptionPassed ? 'PASS' : 'FAIL')
  console.log('AES-GCM decryption:', decryptionPassed ? 'PASS' : 'FAIL')
  console.log('Decrypted text:', decryptedText)

  if (!encryptionPassed || !decryptionPassed) {
    throw new Error('AES-GCM не прошёл проверку backend-вектора')
  }
}
