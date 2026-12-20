import type { CSSProperties } from 'react'

type SkeletonVariant = 'line' | 'block' | 'kpi' | 'chart' | 'map' | 'page'

interface SkeletonProps {
  variant?: SkeletonVariant
  className?: string
  style?: CSSProperties
}

const pulse = 'motion-safe:animate-pulse rounded-card border border-edge bg-inset'

export function Skeleton({ variant = 'line', className = '', style }: SkeletonProps) {
  if (variant === 'page') {
    return (
      <div role="status" className={`space-y-4 ${className}`} style={style}>
        <span className="sr-only">Loading dashboard</span>
        <Skeleton variant="block" className="h-16" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((id) => <Skeleton key={id} variant="kpi" />)}
        </div>
        <Skeleton variant="chart" />
      </div>
    )
  }

  if (variant === 'line' || variant === 'block') {
    return <div aria-hidden className={`${pulse} ${variant === 'line' ? 'h-3' : 'min-h-4'} ${className}`} style={style} />
  }

  const height = { kpi: 'h-9', chart: 'h-[260px]', map: 'h-[480px]' }[variant]
  return (
    <div aria-hidden className={`space-y-4 rounded-panel border border-edge bg-panel p-4 ${className}`} style={style}>
      <Skeleton className="w-1/3" />
      <Skeleton variant="block" className={height} />
      {variant === 'kpi' && <Skeleton className="w-1/2" />}
    </div>
  )
}
