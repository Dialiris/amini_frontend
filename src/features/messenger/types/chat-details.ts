
import type { ChatType } from './chat'

export interface ChatMember {
  user_id: string
  role: string
}

export interface ChatDetails {
  id: string
  type: ChatType
  title: string | null
  created_by: string
  created_at: number
  members: ChatMember[]
}
