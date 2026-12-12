
import type { AuthUser } from '../types/login'

export interface AuthSession {
  accessToken: string
  deviceId?: string
  user?: AuthUser
}

let currentSession: AuthSession | null = null

export function setSession(session: AuthSession): void {
  currentSession = session
}

export function getAccessToken(): string | null {
  return currentSession?.accessToken ?? null
}

export function getCurrentSession(): AuthSession | null {
  return currentSession
}

export function clearSession(): void {
  currentSession = null
}
