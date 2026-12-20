
import { BrainCircuit, Satellite, Waves, Zap } from 'lucide-react'
import { NavLink } from 'react-router-dom'

import type { MetaSnapshot } from '../../lib/contracts'
import { formatCompact } from '../../lib/format'

const navItems = [
  { to: '/dashboard', label: 'Overview', icon: Waves, end: true },
  { to: '/dashboard/assets', label: 'Asset Health', icon: BrainCircuit },
  { to: '/dashboard/grid', label: 'Grid Operations', icon: Zap },
  { to: '/dashboard/corridors', label: 'Corridor Monitor', icon: Satellite },
]

interface SidebarProps {
  meta: MetaSnapshot
  /** Optional className appended to the root <aside> (used to hide on mobile). */
  className?: string
  /** Called whenever a nav link is clicked (used by the mobile drawer to close). */
  onNavigate?: () => void
}

export function Sidebar({ meta, className = '', onNavigate }: SidebarProps) {
  return (
    <aside
      aria-label="Primary navigation"
      className={`flex w-full lg:w-[272px] flex-col gap-5 self-start rounded-panel border border-edge bg-panel p-4 ${className}`}
    >
      <div>
        <div className="flex items-center gap-3">
          <div className="grid h-10 w-10 place-items-center rounded-control bg-accent text-accentInk">
            <Waves className="h-6 w-6" />
          </div>
          <div>
            <p className="font-mono text-eyebrow uppercase text-muted">POWERGRID</p>
            <p className="text-h3 font-semibold text-ink">ER-I Intelligence</p>
          </div>
        </div>
      </div>

      <nav className="space-y-2">
        {navItems.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            onClick={onNavigate}
            className={({ isActive }) =>
              `group relative flex min-h-11 items-center rounded-control border px-3 text-small font-medium transition-colors ${
                isActive
                  ? 'border-edgeStrong bg-inset text-ink'
                  : 'border-transparent text-inkSecondary hover:bg-inset'
              }`
            }
          >
            <span className="flex items-center gap-3">
              <Icon className="h-5 w-5" aria-hidden />
              {label}
            </span>
            <span aria-hidden className="absolute inset-y-2 left-0 hidden w-[3px] rounded-pill bg-accent group-aria-[current=page]:block" />
          </NavLink>
        ))}
      </nav>

      <div className="rounded-card border border-edge bg-inset p-3 tabular-nums">
        <p className="font-mono text-eyebrow uppercase text-muted">Situation Board</p>
        <div className="mt-4 space-y-3 text-small text-ink">
          <div className="flex items-center justify-between">
            <span>Assets</span>
            <strong>{formatCompact(meta.overview.assetCount)}</strong>
          </div>
          <div className="flex items-center justify-between">
            <span>Critical Assets</span>
            <strong className="text-statusCrit">{meta.overview.criticalAssets}</strong>
          </div>
          <div className="flex items-center justify-between">
            <span>High-Risk Corridors</span>
            <strong className="text-statusWarn">{meta.overview.highRiskCorridors}</strong>
          </div>
        </div>
      </div>
    </aside>
  )
}
