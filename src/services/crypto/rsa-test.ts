
import { generateRsaKeyPair } from './key-generation'
import {
  encryptAesKey,
  decryptAesKey,
} from './rsa'

export async function testRsaOaep(): Promise<void> {
  const keyPair = await generateRsaKeyPair()

  const originalAesKey = crypto.getRandomValues(
    new Uint8Array(32),
  )

  const encryptedAesKey = await encryptAesKey(
    originalAesKey,
    keyPair.publicKey,
  )

  const decryptedAesKey = await decryptAesKey(
    encryptedAesKey,
    keyPair.privateKey,
  )

  const isEqual =
    originalAesKey.length === decryptedAesKey.length &&
    originalAesKey.every(
      (byte, index) => byte === decryptedAesKey[index],
    )

  console.log(
    'RSA-OAEP encryption/decryption:',
    isEqual ? 'PASS' : 'FAIL',
  )

  console.log('Original key length:', originalAesKey.length)
  console.log('Encrypted key length:', encryptedAesKey.length)
  console.log('Decrypted key length:', decryptedAesKey.length)

  if (!isEqual) {
    throw new Error('RSA-OAEP проверка не пройдена')
  }
}
