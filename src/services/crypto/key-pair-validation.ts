
export async function validateRsaKeyPair(
  publicKey: CryptoKey,
  privateKey: CryptoKey,
): Promise<void> {
  if (!globalThis.crypto?.subtle) {
    throw new Error('Web Crypto API недоступен')
  }

  if (
    publicKey.type !== 'public' ||
    privateKey.type !== 'private' ||
    publicKey.algorithm.name !== 'RSA-OAEP' ||
    privateKey.algorithm.name !== 'RSA-OAEP'
  ) {
    throw new Error('Некорректная пара RSA-ключей')
  }

  // Создаём случайные тестовые данные.
  const originalData = crypto.getRandomValues(
    new Uint8Array(32),
  )

  // Шифруем публичным ключом.
  const encryptedData = await crypto.subtle.encrypt(
    { name: 'RSA-OAEP' },
    publicKey,
    originalData,
  )

  // Расшифровываем приватным ключом.
  const decryptedData = await crypto.subtle.decrypt(
    { name: 'RSA-OAEP' },
    privateKey,
    encryptedData,
  )

  const result = new Uint8Array(decryptedData)

  // Проверяем совпадение исходных и расшифрованных данных.
  const isEqual =
    result.length === originalData.length &&
    result.every((byte, index) => byte === originalData[index])

  if (!isEqual) {
    throw new Error(
      'Публичный и приватный ключи не образуют одну пару',
    )
  }
}
