
export interface LoginRequest {
  username: string
  password: string
  device:
    | { name: string }
    | { device_id: string }
}

export interface AuthUser {
  id: string
  username: string
  created_at: number
}

export interface LoginResponse {
  access_token: string
  token_type: 'Bearer'
  expires_in: number
  device_id: string
  user: AuthUser
}
