
export interface MessageSyncPayload {
  id: string
  chat_id: string
  sender_id: string
  sender_device_id: string
  client_msg_id: string
  seq: number
  type: string
  data: string
  iv: string
  key: string
  mentions: string[]
  created_at: number
}

export interface StatusUpdatePayload {
  message_id: string
  chat_id: string
  status: 'delivered' | 'read'
  by: string
  at: number
}

export interface UnreadUpdatePayload {
  chat_id: string
  count: number
}

export interface NotificationPayload {
  chat_id: string
  message_id: string
  sender_id: string
  priority: string
}

export interface GroupUpdatedPayload {
  chat_id: string
  action: string
  name?: string
  user_id?: string
  role?: string
}

export interface DeviceEventPayload {
  event: 'key_registered' | 'key_changed' | 'device_revoked'
  device_id: string
  fingerprint?: string
}

export type MessengerSyncEvent =
  | {
      seq: number
      type: 'message' | 'message_sync'
      payload: MessageSyncPayload
    }
  | {
      seq: number
      type: 'status_update'
      payload: StatusUpdatePayload
    }
  | {
      seq: number
      type: 'unread_update'
      payload: UnreadUpdatePayload
    }
  | {
      seq: number
      type: 'notification'
      payload: NotificationPayload
    }
  | {
      seq: number
      type: 'group_updated'
      payload: GroupUpdatedPayload
    }
  | {
      seq: number
      type: 'device_event'
      payload: DeviceEventPayload
    }
