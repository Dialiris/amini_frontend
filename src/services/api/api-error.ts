import type {
  ApiErrorDetail,
  ApiErrorResponse,
} from '../../shared/types/api'

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly requestId?: string
  readonly details?: ApiErrorDetail[]

  constructor(
    status: number,
    error: ApiErrorResponse['error'],
  ) {
    super(error.message)

    this.name = 'ApiError'
    this.status = status
    this.code = error.code
    this.requestId = error.request_id
    this.details = error.details
  }
}