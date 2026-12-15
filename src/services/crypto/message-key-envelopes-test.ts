
import { generateRsaKeyPair } from './key-generation'
import { decryptAesKey } from './rsa'
import { calculateKeyFingerprint } from './fingerprint'

import { createMessageKeyEnvelopes } from '../../features/messenger/api/create-message-key-envelopes'

import type { ChatEncryptionKeys } from '../../features/messenger/api/get-chat-encryption-keys'
import type { UserDeviceKey } from '../../features/messenger/api/user-keys'

function bytesToBase64(bytes: Uint8Array): string {
  const binary = Array.from(
    bytes,
    (byte) => String.fromCharCode(byte),
  ).join('')

  return btoa(binary)
}

function base64ToBytes(value: string): Uint8Array {
  const binary = atob(value)

  return Uint8Array.from(
    binary,
    (character) => character.charCodeAt(0),
  )
}

function areBytesEqual(
  first: Uint8Array,
  second: Uint8Array,
): boolean {
  return (
    first.length === second.length &&
    first.every((byte, index) => byte === second[index])
  )
}

export async function testMessageKeyEnvelopes(): Promise<void> {
  const originalAesKey = crypto.getRandomValues(
    new Uint8Array(32),
  )

  const testDevices = await Promise.all(
    ['device-1', 'device-2', 'device-3'].map(
      async (deviceId) => {
        const keyPair = await generateRsaKeyPair()

        const spki = await crypto.subtle.exportKey(
          'spki',
          keyPair.publicKey,
        )

        const publicKeyBase64 = bytesToBase64(
          new Uint8Array(spki),
        )

        const fingerprint = await calculateKeyFingerprint(
          keyPair.publicKey,
        )

        const device: UserDeviceKey = {
          device_id: deviceId,
          pubkey: publicKeyBase64,
          fingerprint,
          trustStatus: 'unchanged',
        }

        return {
          device,
          privateKey: keyPair.privateKey,
        }
      },
    ),
  )

  const encryptionKeys: ChatEncryptionKeys = {
    chatId: 'test-chat',
    members: [
      {
        userId: 'user-1',
        devices: [
          testDevices[0].device,
          testDevices[1].device,
        ],
      },
      {
        userId: 'user-2',
        devices: [testDevices[2].device],
      },
    ],
  }

  const envelopes = await createMessageKeyEnvelopes(
    originalAesKey,
    encryptionKeys,
  )

  if (envelopes.length !== testDevices.length) {
    throw new Error('Количество RSA-конвертов не совпадает с количеством устройств')
  }

  const envelopeIds = new Set(
    envelopes.map((envelope) => envelope.device_id),
  )

  if (envelopeIds.size !== envelopes.length) {
    throw new Error('Обнаружены повторяющиеся ID устройств в конвертах')
  }

  for (const testDevice of testDevices) {
    const envelope = envelopes.find(
      (item) => item.device_id === testDevice.device.device_id,
    )

    if (!envelope) {
      throw new Error(
        `Не найден конверт для устройства ${testDevice.device.device_id}`,
      )
    }

    const encryptedKey = base64ToBytes(envelope.key)

    const decryptedKey = await decryptAesKey(
      encryptedKey,
      testDevice.privateKey,
    )

    if (!areBytesEqual(originalAesKey, decryptedKey)) {
      throw new Error(
        `AES-ключ не совпадает для устройства ${testDevice.device.device_id}`,
      )
    }
  }

  console.log('Message key envelopes: PASS')
  console.log('Number of devices:', testDevices.length)
  console.log('Number of envelopes:', envelopes.length)
  console.log('AES key decrypted successfully on every device')
}
