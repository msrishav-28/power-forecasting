import { isAxiosError } from 'axios'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { apiClient } from '../../api/client'
import { useAuth } from '../../hooks/use-auth'
import type { TokenResponse } from '../../lib/contracts'

export function AuthDialog() {
  const { dialogOpen } = useAuth()
  return dialogOpen ? <LoginForm /> : null
}

function LoginForm() {
  const { signIn, closeAuthDialog } = useAuth()
  const dialog = useRef<HTMLDialogElement>(null)
  const request = useRef<AbortController | null>(null)
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState('')

  useEffect(() => {
    const previous = document.activeElement
    const modal = dialog.current!
    modal.showModal()
    modal.querySelector<HTMLInputElement>('input[type=password]')?.focus()
    return () => {
      request.current?.abort()
      modal.close()
      if (previous instanceof HTMLElement && previous.isConnected && previous !== document.body) {
        previous.focus()
      } else {
        document.getElementById('operator-session')?.focus()
      }
    }
  }, [])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    const fields = new FormData(event.currentTarget)
    const controller = new AbortController()
    request.current = controller
    setPending(true)
    setMessage('')
    try {
      const { data } = await apiClient.post<TokenResponse>('/api/auth/login', {
        username: fields.get('username'), password: fields.get('password'),
      }, { signal: controller.signal })
      if (!controller.signal.aborted) signIn(data)
    } catch (error) {
      if (controller.signal.aborted) return
      const status = isAxiosError(error) ? error.response?.status : undefined
      if (status === 401) setMessage('Incorrect username or password.')
      else if (status === 503) setMessage('Operator sign-in is unavailable. Contact your administrator.')
      else if (status === 429) setMessage('Too many sign-in attempts. Try again later.')
      else if (!isAxiosError(error)) setMessage('Enable session storage to sign in.')
      else setMessage('Cannot reach the sign-in service. Check your connection and try again.')
      setPending(false)
    }
  }

  const field = 'mt-1 block min-h-11 w-full rounded-control border border-edgeStrong bg-inset px-3'
  return (
    <dialog ref={dialog} role="dialog" aria-modal="true" aria-labelledby="operator-title"
      onCancel={closeAuthDialog}
      onKeyDown={event => {
        if (event.key === 'Escape') {
          event.preventDefault()
          closeAuthDialog()
        }
      }}
      className="m-auto w-full max-w-sm rounded-card border border-edge bg-panel p-5 text-ink">
      <form onSubmit={submit} className="space-y-4 text-small">
        <h2 id="operator-title" className="text-h3 font-semibold">Operator sign-in</h2>
        <label className="block">Username
          <input name="username" autoComplete="username" required maxLength={64} defaultValue="operator" className={field} />
        </label>
        <label className="block">Password
          <input name="password" type="password" autoComplete="current-password" required maxLength={128} className={field} />
        </label>
        {message && <p role="alert" className="rounded-control bg-statusCritBg p-3 text-statusCrit">{message}</p>}
        <div className="flex justify-end gap-3">
          <button type="button" className="min-h-11 px-3" onClick={closeAuthDialog}>Cancel</button>
          <button disabled={pending} className="min-h-11 rounded-control bg-accent px-4 font-semibold text-accentInk">
            {pending ? 'Signing in…' : 'Sign in'}
          </button>
        </div>
      </form>
    </dialog>
  )
}
