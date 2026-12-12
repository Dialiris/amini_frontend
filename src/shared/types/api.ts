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