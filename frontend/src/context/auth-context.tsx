import { useEffect, useState, type ReactNode } from 'react'
import { readSession, registerUnauthorized, saveSession } from '../api/client'
import { AuthContext } from '../hooks/use-auth'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState(readSession)
  const [dialogOpen, setDialogOpen] = useState(false)

  function signOut() {
    saveSession()
    setSession(null)
  }

  useEffect(() => registerUnauthorized(() => {
    setSession(null)
    setDialogOpen(true)
  }), [])

  useEffect(() => {
    if (!session) {
      saveSession()
      return
    }
    let timer: number
    function scheduleExpiry(expiry: number) {
      const remaining = expiry - Date.now()
      timer = window.setTimeout(() => {
        if (expiry > Date.now()) scheduleExpiry(expiry)
        else signOut()
      }, Math.min(remaining, 2147483647))
    }
    scheduleExpiry(session.expiry)
    return () => window.clearTimeout(timer)
  }, [session])

  return (
    <AuthContext.Provider value={{
      username: session?.username,
      dialogOpen,
      openAuthDialog: () => setDialogOpen(true),
      closeAuthDialog: () => setDialogOpen(false),
      signIn: data => {
        saveSession(data)
        setSession(readSession())
        setDialogOpen(false)
      },
      signOut,
    }}>
      {children}
    </AuthContext.Provider>
  )
}
