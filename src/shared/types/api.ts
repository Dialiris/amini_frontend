
export interface ApiResponse<T> {
  data: T
}

export interface ApiErrorDetail {
  field: string
  reason: string
}

export interface ApiErrorResponse {
  error: {
    code: string
    message: string
    request_id?: string
    details?: ApiErrorDetail[]
  }
}

export interface HealthResponse {
  status: 'ok'
}

export interface ReadyResponse {
  status: 'ready'
}

export interface PaginatedResponse<T> {
  items: T[]
  next_cursor?: string | null
}

export interface PaginationParams {
  limit?: number
  cursor?: string
}
