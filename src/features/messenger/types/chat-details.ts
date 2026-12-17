
import type { ChatType } from './chat'

export type ChatMemberRole = 'owner' | 'admin' | 'member'

export interface ChatMember {
  user_id: string
  role: ChatMemberRole
  joined_at: number
  visible_from_seq: number
  last_read_seq: number
  notifications_muted: boolean
}

export interface ChatDetails {
  id: string
  type: ChatType
  title: string | null
  created_by: string
  created_at: number
  members: ChatMember[]
}
