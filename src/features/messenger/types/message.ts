export type MessageType = 'text' | 'file'

export type MessageStatus = 'sent' | 'delivered' | 'read'

export interface EncryptedMessage {
  id: string
  chat_id: string
  sender_id: string
  sender_device_id: string
  client_msg_id: string
  seq: number
  type: MessageType
  data?: string
  iv?: string
  key?: string
  mentions: string[]
  created_at: number
  available?: boolean
  status?: MessageStatus
}

export interface DecryptedTextMessage {
  v: 1
  kind: 'text'
  text: string
}

export interface MessageRecord extends EncryptedMessage {
  decryptedText?: string
  decryptionStatus:
    | 'pending'
    | 'decrypted'
    | 'unavailable'
    | 'unsupported'
    | 'failed'
  decryptedFile?: DecryptedFileMessage
}

export interface DecryptedFileMessage {
  v: 1
  kind: 'file'
  file_id: string
  name: string
  mime: string
  size: number
  file_key: string
  file_iv: string
}