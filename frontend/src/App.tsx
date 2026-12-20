import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'

import { AuthProvider } from './context/auth-context'
import { AuthDialog } from './components/shared/AuthDialog'
import { ErrorBoundary } from './components/shared/ErrorBoundary'
import { NotFoundPage } from './pages/NotFoundPage'
import { Skeleton } from './components/layout/Skeleton'

const DashboardLayout = lazy(() =>
  import('./pages/DashboardLayout').then((module) => ({ default: module.DashboardLayout })),
)
const OverviewPage = lazy(() => import('./pages/OverviewPage').then((module) => ({ default: module.OverviewPage })))
const AssetsPage = lazy(() => import('./pages/AssetsPage').then((module) => ({ default: module.AssetsPage })))
const GridPage = lazy(() => import('./pages/GridPage').then((module) => ({ default: module.GridPage })))
const CorridorsPage = lazy(() =>
  import('./pages/CorridorsPage').then((module) => ({ default: module.CorridorsPage })),
)

function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <AuthDialog />
        <Suspense
          fallback={
            <div className="mx-auto max-w-content px-4 py-gutter sm:px-6 lg:px-8">
              <Skeleton variant="page" />
            </div>
          }
        >
          <Routes>
            <Route path="/" element={<Navigate to="/dashboard" replace />} />
            <Route path="/dashboard" element={<DashboardLayout />}>
              <Route index element={<OverviewPage />} />
              <Route path="assets" element={<AssetsPage />} />
              <Route path="grid" element={<GridPage />} />
              <Route path="corridors" element={<CorridorsPage />} />
            </Route>
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </Suspense>
      </AuthProvider>
    </ErrorBoundary>
  )
}

export default App
