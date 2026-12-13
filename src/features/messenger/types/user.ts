export interface MessengerUser {
  id: string
  username: string
  online: boolean
  created_at: number
}

export interface UsersResponse {
  items: MessengerUser[]
  next_cursor: string | null
}

export interface UsersQuery {
  q?: string
  limit?: number
  cursor?: string
}