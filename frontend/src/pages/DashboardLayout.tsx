import { useEffect } from 'react'
import { Outlet } from 'react-router-dom'

import { MobileNav } from '../components/layout/MobileNav'
import { Skeleton } from '../components/layout/Skeleton'
import { Toolbar } from '../components/layout/Toolbar'
import { TopNav } from '../components/layout/TopNav'
import { FilterBar } from '../components/shared/FilterBar'
import { Sidebar } from '../components/shared/Sidebar'
import { useDashboardFilters } from '../hooks/use-dashboard-filters'
import { useMetaSnapshot } from '../hooks/use-snapshots'

export function DashboardLayout() {
  const metaQuery = useMetaSnapshot()
  const { hydrateFromMeta } = useDashboardFilters()

  useEffect(() => {
    if (metaQuery.data) {
      hydrateFromMeta(metaQuery.data)
    }
  }, [hydrateFromMeta, metaQuery.data])

  if (metaQuery.isPending && !metaQuery.isPaused) {
    return (
      <main className="mx-auto max-w-content p-4">
        <Skeleton variant="page" />
      </main>
    )
  }

  if (metaQuery.isError || !metaQuery.data) {
    return (
      <main className="grid min-h-screen place-items-center bg-canvas p-4">
        <section role="alert" className="w-full max-w-md space-y-4 rounded-panel border border-edge bg-panel p-6">
          <p className="font-mono text-eyebrow uppercase text-muted">Dashboard unavailable</p>
          <h1 className="text-h2 font-semibold text-ink">{metaQuery.isPaused ? 'Waiting for a network connection' : 'Could not load dashboard data'}</h1>
          <button type="button" className="min-h-11 rounded-control bg-accent px-4 text-small font-semibold text-accentInk hover:bg-accentHover" onClick={() => void metaQuery.refetch()}>Retry</button>
        </section>
      </main>
    )
  }

  const meta = metaQuery.data

  return (
    <div className="min-h-screen">
      <a href="#main-content" className="sr-only focus:fixed focus:left-3 focus:top-2 focus:z-[1002] focus:not-sr-only focus:rounded-control focus:bg-accent focus:p-3 focus:text-accentInk">
        Skip to main content
      </a>
      <TopNav
        meta={meta}
        toolbar={<Toolbar />}
        leading={
          <MobileNav>
            {(close) => <Sidebar meta={meta} onNavigate={close} />}
          </MobileNav>
        }
      />
      <div className="mx-auto flex max-w-content gap-gutter px-4 py-gutter sm:px-6 lg:px-8">
        <Sidebar meta={meta} className="hidden shrink-0 lg:flex" />
        <main id="main-content" tabIndex={-1} className="min-w-0 flex-1 space-y-gutter">
          <FilterBar meta={meta} />
          <Outlet />
        </main>
      </div>
    </div>
  )
}
