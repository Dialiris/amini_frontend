
export const RSA_KEY_CONFIG: RsaHashedKeyGenParams = {
  name: 'RSA-OAEP',
  modulusLength: 2048,
  publicExponent: new Uint8Array([1, 0, 1]),
  hash: 'SHA-256',
}

export async function generateRsaKeyPair(): Promise<CryptoKeyPair> {
  if (!globalThis.crypto?.subtle) {
    throw new Error('Web Crypto API недоступен')
  }

  return crypto.subtle.generateKey(
    RSA_KEY_CONFIG,
    false,
    ['encrypt', 'decrypt'],
  ) as Promise<CryptoKeyPair>
}
