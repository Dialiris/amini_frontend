
import {
  importRsaPublicKey,
} from './user-keys'

import {
  validateChatEncryptionKeys,
  type ChatEncryptionKeys,
} from './get-chat-encryption-keys'

import { encryptAesKey } from '../../../services/crypto/rsa'

export interface MessageKeyEnvelope {
  device_id: string
  key: string
}

function bytesToBase64(bytes: Uint8Array): string {
  const binary = Array.from(
    bytes,
    (byte) => String.fromCharCode(byte),
  ).join('')

  return btoa(binary)
}

export async function createMessageKeyEnvelopes(
  aesKey: Uint8Array,
  encryptionKeys: ChatEncryptionKeys,
): Promise<MessageKeyEnvelope[]> {
  if (aesKey.length !== 32) {
    throw new Error('AES-256 ключ должен содержать 32 байта')
  }

  validateChatEncryptionKeys(encryptionKeys)

  const envelopes = await Promise.all(
    encryptionKeys.members.flatMap((member) =>
      member.devices.map(async (device) => {
        const publicKey = await importRsaPublicKey(device.pubkey)

        const encryptedKey = await encryptAesKey(
          aesKey,
          publicKey,
        )

        return {
          device_id: device.device_id,
          key: bytesToBase64(encryptedKey),
        }
      }),
    ),
  )

  if (envelopes.length === 0) {
    throw new Error('Не удалось сформировать ключи для устройств')
  }

  return envelopes
}
