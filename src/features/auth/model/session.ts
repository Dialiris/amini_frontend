
import type { AuthUser } from '../types/login'

export interface AuthSession {
  accessToken: string
  deviceId?: string
  user?: AuthUser
}

const USER_STORAGE_KEY = 'amini_user'

let currentSession: AuthSession | null = null

function getStoredUser(): AuthUser | undefined {
  try {
    const storedUser = localStorage.getItem(USER_STORAGE_KEY)

    if (!storedUser) {
      return undefined
    }

    const user: unknown = JSON.parse(storedUser)

    if (
      typeof user === 'object' &&
      user !== null &&
      'id' in user &&
      'username' in user &&
      'created_at' in user &&
      typeof user.id === 'string' &&
      typeof user.username === 'string' &&
      typeof user.created_at === 'number'
    ) {
      return user as AuthUser
    }

    return undefined
  } catch {
    return undefined
  }
}

export function setSession(session: AuthSession): void {
  currentSession = session

  if (session.user) {
    localStorage.setItem(
      USER_STORAGE_KEY,
      JSON.stringify(session.user),
    )
  }
}

export function getAccessToken(): string | null {
  return currentSession?.accessToken ?? null
}

export function getCurrentSession(): AuthSession | null {
  if (!currentSession) {
    return null
  }

  return {
    ...currentSession,
    user: currentSession.user ?? getStoredUser(),
  }
}

export function clearSession(): void {
  currentSession = null
  localStorage.removeItem(USER_STORAGE_KEY)
}
