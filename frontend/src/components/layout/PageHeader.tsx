import type { ReactNode } from 'react'

import { formatDateTime } from '../../lib/format'

interface PageHeaderProps {
  eyebrow?: string
  title: string
  subtitle?: string
  lastUpdated?: string
  actions?: ReactNode
  className?: string
}

export function PageHeader({
  eyebrow,
  title,
  subtitle,
  lastUpdated,
  actions,
  className = '',
}: PageHeaderProps) {
  return (
    <header className={className}>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex items-stretch gap-4">
          <span aria-hidden className="w-[3px] shrink-0 rounded-pill bg-accent" />
          <div className="min-w-0">
            {eyebrow && (
              <p className="font-mono text-eyebrow uppercase text-muted">{eyebrow}</p>
            )}
            <h1 className="mt-1 text-display font-semibold text-ink">{title}</h1>
            {subtitle && (
              <p className="mt-2 max-w-2xl text-body text-muted">{subtitle}</p>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {lastUpdated && (
            <div className="inline-flex items-center gap-2 rounded-pill border border-edge bg-panel px-3 py-2 text-small tabular-nums text-muted">
              <span className="h-1.5 w-1.5 rounded-pill bg-statusOk" aria-hidden />
              <span className="font-mono text-eyebrow uppercase">Updated</span>
              <span className="text-ink">{formatDateTime(lastUpdated)}</span>
            </div>
          )}
          {actions}
        </div>
      </div>
    </header>
  )
}
