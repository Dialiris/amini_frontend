
export type ChatType = 'direct' | 'group'

export interface Chat {
  id: string
  type: ChatType
  title: string | null
  peer_username?: string
  created_by: string
  created_at: number
  unread_count: number
  notifications_muted: boolean
}

export interface ChatsResponse {
  items: Chat[]
}
