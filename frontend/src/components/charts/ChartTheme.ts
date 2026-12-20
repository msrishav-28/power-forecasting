/**
 * Shared Recharts styling — constants only.
 * For React components (GlassTooltip, ChartGradients) see ./ChartComponents.tsx.
 */

export const chartPalette = {
  primary: 'var(--chart-1)',
  secondary: 'var(--chart-3)',
  accent: 'var(--chart-4)',
  warn: 'var(--chart-2)',
  ink: 'var(--text-primary)',
  muted: 'var(--text-muted)',
} as const

export const chartGrid = {
  stroke: 'var(--chart-grid)',
  strokeWidth: 1,
  strokeDasharray: '0',
  vertical: false,
} as const

export const chartAxis = {
  axisLine: false as const,
  tickLine: false as const,
  tick: {
    fill: 'var(--chart-axis)',
    fontFamily: '"JetBrains Mono", monospace',
    fontSize: 11,
    letterSpacing: 0.5,
  },
}

/** Defs IDs that pages can reference by string. */
export const areaGradientIds = {
  primary: 'chart-area-primary',
  secondary: 'chart-area-secondary',
  accent: 'chart-area-accent',
  warn: 'chart-area-warn',
}
