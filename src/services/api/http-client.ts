
import { API_CONFIG } from './config'
import { ApiError } from './api-error'
import type { ApiErrorResponse } from '../../shared/types/api'

interface RequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown
  accessToken?: string | null
  timeout?: number
}

async function request<T>(
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  const {
    body,
    accessToken,
    timeout = API_CONFIG.timeout,
    headers: customHeaders,
    signal,
    ...fetchOptions
  } = options

  const headers = new Headers(customHeaders)

  if (accessToken) {
    headers.set('Authorization', `Bearer ${accessToken}`)
  }

  if (body !== undefined && !(body instanceof FormData)) {
    headers.set('Content-Type', 'application/json')
  }

  const controller = new AbortController()
  let isTimeout = false

  const timeoutId = setTimeout(() => {
    isTimeout = true
    controller.abort()
  }, timeout)

  const abortRequest = () => controller.abort()

  if (signal?.aborted) {
    controller.abort()
  } else {
    signal?.addEventListener('abort', abortRequest, { once: true })
  }

  try {
    const response = await fetch(`${API_CONFIG.baseUrl}${path}`, {
      ...fetchOptions,
      headers,
      body:
        body === undefined
          ? undefined
          : body instanceof FormData
            ? body
            : JSON.stringify(body),
      signal: controller.signal,
    })

    const responseText = await response.text()

    let responseBody: unknown = null

    if (responseText) {
      try {
        responseBody = JSON.parse(responseText)
      } catch {
        responseBody = responseText
      }
    }

    if (!response.ok) {
      const errorResponse = responseBody as ApiErrorResponse | null

      if (
        errorResponse &&
        typeof errorResponse === 'object' &&
        'error' in errorResponse &&
        errorResponse.error?.code &&
        errorResponse.error?.message
      ) {
        throw new ApiError(response.status, errorResponse.error)
      }

      throw new ApiError(response.status, {
        code: 'HTTP_ERROR',
        message: 'Произошла ошибка при обращении к серверу',
      })
    }

    return responseBody as T
  } catch (error) {
    if (error instanceof ApiError) {
      throw error
    }

    if (controller.signal.aborted) {
      if (isTimeout) {
        throw new Error('Время ожидания ответа сервера истекло', {
          cause: error,
        })
      }

      throw new Error('Запрос был отменён', {
        cause: error,
      })
    }

    throw new Error('Не удалось связаться с сервером', {
      cause: error,
    })
  } finally {
    clearTimeout(timeoutId)
    signal?.removeEventListener('abort', abortRequest)
  }
}

export const apiClient = {
  get<T>(path: string, options?: RequestOptions) {
    return request<T>(path, { ...options, method: 'GET' })
  },

  post<T>(path: string, body?: unknown, options?: RequestOptions) {
    return request<T>(path, { ...options, method: 'POST', body })
  },

  put<T>(path: string, body?: unknown, options?: RequestOptions) {
    return request<T>(path, { ...options, method: 'PUT', body })
  },

  patch<T>(path: string, body?: unknown, options?: RequestOptions) {
    return request<T>(path, { ...options, method: 'PATCH', body })
  },

  delete<T>(path: string, options?: RequestOptions) {
    return request<T>(path, { ...options, method: 'DELETE' })
  },
}
