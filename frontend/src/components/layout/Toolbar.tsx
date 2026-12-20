import { ChevronRight, RefreshCw } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'

const ROUTE_LABELS: Record<string, string> = {
  dashboard: 'Overview',
  assets: 'Asset Health',
  grid: 'Grid Operations',
  corridors: 'Corridor Monitor',
  overview: 'Overview',
}

interface ToolbarProps {
  className?: string
  /** Optional refresh handler. Defaults to window.location.reload(). */
  onRefresh?: () => void
}

export function Toolbar({ className = '', onRefresh }: ToolbarProps) {
  const { pathname } = useLocation()
  const route = pathname.split('/').filter(Boolean).pop() ?? 'dashboard'

  return (
    <>
      <nav aria-label="Breadcrumb" className={`flex min-w-0 flex-1 items-center gap-2 text-small ${className}`}>
        <Link to="/dashboard" className="flex min-h-11 items-center font-semibold hover:text-accent">
          POWERGRID ER-I
        </Link>
        <ChevronRight className="hidden text-muted sm:block" size={16} aria-hidden />
        <span aria-current="page" className="hidden truncate text-inkSecondary sm:block">{ROUTE_LABELS[route]}</span>
      </nav>
      <button type="button" aria-label="Refresh dashboard" onClick={onRefresh ?? (() => window.location.reload())}
        className="flex h-11 min-w-11 items-center justify-center gap-2 rounded-control border border-edge px-3 text-small hover:bg-inset">
        <RefreshCw size={16} aria-hidden />
        <span className="hidden md:inline">Refresh</span>
      </button>
    </>
  )
}
