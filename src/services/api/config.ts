const API_BASE_URL = (
  import.meta.env.VITE_API_URL || 'http://localhost:8000'
).replace(/\/+$/, '')

export const API_CONFIG = {
  baseUrl: API_BASE_URL,
  timeout: 15_000,
} as const