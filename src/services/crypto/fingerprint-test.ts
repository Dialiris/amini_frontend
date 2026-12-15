import { generateRsaKeyPair } from './key-generation'
import { calculateKeyFingerprint } from './fingerprint'

export async function testKeyFingerprint() {
  const keyPair = await generateRsaKeyPair()
  const fingerprint = await calculateKeyFingerprint(keyPair.publicKey)

  console.log('Fingerprint:', fingerprint)
  console.log('Length:', fingerprint.length)
  console.log('Format:', /^[0-9a-f]{64}$/.test(fingerprint))
}