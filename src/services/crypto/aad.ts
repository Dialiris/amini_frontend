
export interface MessageAadParams {
  chatId: string
  clientMsgId: string
  senderDeviceId: string
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

const CHAT_ID_PATTERN =
  /^(?:[0-9a-f]{64}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/

export function createMessageAad({
  chatId,
  clientMsgId,
  senderDeviceId,
}: MessageAadParams): Uint8Array {
  if (
    !CHAT_ID_PATTERN.test(chatId) ||
    !UUID_PATTERN.test(clientMsgId) ||
    !UUID_PATTERN.test(senderDeviceId)
  ) {
    throw new Error(
      'Некорректный формат идентификаторов для формирования AAD',
    )
  }

  const value = `${chatId}:${clientMsgId}:${senderDeviceId}`

  return new TextEncoder().encode(value)
}


export function createFileAad(params: MessageAadParams): Uint8Array {
  const messageAad = createMessageAad(params)
  const prefix = new TextEncoder().encode('file:')
  const result = new Uint8Array(prefix.length + messageAad.length)

  result.set(prefix, 0)
  result.set(messageAad, prefix.length)

  return result
}
