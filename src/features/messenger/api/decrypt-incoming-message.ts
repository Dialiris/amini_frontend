
import { getCurrentSession } from '../../auth/model/session'
import { getCryptoKeyPair } from '../../../services/crypto/key-storage'

import { decryptMessage } from './decrypt-message'
import type {
  EncryptedMessage,
} from '../types/message'

export async function decryptIncomingMessage(
  message: EncryptedMessage,
) {
  const session = getCurrentSession()

  if (!session?.user?.id || !session.deviceId) {
    throw new Error(
      'Не удалось определить пользователя или устройство текущей сессии',
    )
  }

  const keyPair = await getCryptoKeyPair(
    session.user.id,
    session.deviceId,
  )

  if (!keyPair) {
    throw new Error(
      'Локальный приватный ключ текущего устройства не найден',
    )
  }

  return decryptMessage(message, keyPair.privateKey)
}
