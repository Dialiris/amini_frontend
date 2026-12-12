
import { createContext, useContext } from 'react'

import type { AuthSession } from '../../features/auth/model/session'

export type AuthStatus =
  | 'loading'
  | 'authenticated'
  | 'unauthenticated'
  | 'error'

export interface AuthContextValue {
  status: AuthStatus
  isAuthenticated: boolean
  authenticate: (session: AuthSession) => void
  unauthenticate: () => void
  logout: () => Promise<void>
}

export const AuthContext = createContext<AuthContextValue | null>(null)

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)

  if (!context) {
    throw new Error('useAuth должен использоваться внутри AuthProvider')
  }

  return context
}
