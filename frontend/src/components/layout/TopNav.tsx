import { Moon, Sun } from 'lucide-react'
import type { ReactNode } from 'react'

import { useAuth } from '../../hooks/use-auth'
import { useCapabilities } from '../../hooks/use-capabilities'
import { useTheme } from '../../hooks/use-theme'
import type { MetaSnapshot } from '../../lib/contracts'
import { Toolbar } from './Toolbar'

interface TopNavProps {
  meta: MetaSnapshot
  leading?: ReactNode
  toolbar?: ReactNode
}

export function TopNav({ meta, leading, toolbar = <Toolbar /> }: TopNavProps) {
  const { theme, toggleTheme } = useTheme()
  const { username, signOut, openAuthDialog } = useAuth()
  const { data, isError } = useCapabilities()
  const models = Object.values(data?.models ?? {})
  const status = isError ? 'Offline · Snapshots' : data?.active_profile === 'core'
    ? 'Core' + (data.memory_limit_mb ? ' · ' + data.memory_limit_mb + 'MB mode' : '')
    : data ? 'Full · ' + models.filter(model => model.loaded).length + '/' + models.length : null
  const next = theme === 'dark' ? 'Light' : 'Dark'
  const Icon = theme === 'dark' ? Sun : Moon

  return (
    <header className="sticky top-0 z-[1001] h-16 border-b border-edge bg-panel">
      <div className="mx-auto flex h-full max-w-content items-center gap-1 px-2 sm:gap-3 sm:px-6 lg:px-8">
        {leading}
        {toolbar}
        {status && (
          <span title={meta.app.region} className="hidden shrink-0 rounded-pill bg-inset px-3 py-1 font-mono text-eyebrow uppercase tabular-nums text-muted lg:inline">
            {status}
          </span>
        )}
        <button id="operator-session" type="button" onClick={username ? signOut : openAuthDialog}
          className="min-h-11 shrink-0 rounded-control border border-edge px-2 text-small font-medium hover:bg-inset">
          {username && <span className="hidden sm:inline">{username} · </span>}
          {username ? 'Sign out' : 'Sign in'}
        </button>
        <button type="button" onClick={toggleTheme} aria-label={`Switch to ${next} theme`}
          className="flex min-h-11 items-center gap-2 rounded-control border border-edge px-3 text-small font-medium hover:bg-inset">
          <Icon size={16} aria-hidden />
          <span className="hidden sm:inline">{next}</span>
        </button>
      </div>
    </header>
  )
}
