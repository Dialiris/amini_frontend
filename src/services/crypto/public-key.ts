
export async function exportPublicKey(
  publicKey: CryptoKey,
): Promise<string> {
  if (
    publicKey.type !== 'public' ||
    publicKey.algorithm.name !== 'RSA-OAEP'
  ) {
    throw new Error('Некорректный RSA публичный ключ')
  }

  const exported = await crypto.subtle.exportKey('spki', publicKey)

  const bytes = new Uint8Array(exported)

  let binary = ''

  for (const byte of bytes) {
    binary += String.fromCharCode(byte)
  }

  return btoa(binary)
}
