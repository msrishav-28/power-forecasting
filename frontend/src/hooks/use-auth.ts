import { createContext, useContext } from 'react'
import type { TokenResponse } from '../lib/contracts'

export const AuthContext = createContext<{
  username?: string
  dialogOpen: boolean
  openAuthDialog: () => void
  closeAuthDialog: () => void
  signIn: (session: TokenResponse) => void
  signOut: () => void
} | null>(null)

export function useAuth() {
  const auth = useContext(AuthContext)
  if (!auth) throw new Error('Missing AuthProvider')
  return auth
}
