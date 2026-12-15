
export async function calculateKeyFingerprint(
  publicKey: CryptoKey,
): Promise<string> {
  if (
    publicKey.type !== 'public' ||
    publicKey.algorithm.name !== 'RSA-OAEP'
  ) {
    throw new Error('Некорректный публичный RSA-ключ')
  }

  const spki = await crypto.subtle.exportKey('spki', publicKey)
  const hash = await crypto.subtle.digest('SHA-256', spki)

  return Array.from(new Uint8Array(hash))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')
}
