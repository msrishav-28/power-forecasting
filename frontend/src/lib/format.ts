import { format } from 'date-fns'

export function formatNumber(value: number, suffix = '') {
  return `${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 1 }).format(value)}${suffix}`
}

export function formatCompact(value: number) {
  return new Intl.NumberFormat('en-IN', {
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(value)
}

export function formatDateTime(value: string) {
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return value
  return format(parsed, 'dd MMM yyyy, HH:mm')
}

export function toDateInputValue(value: string) {
  return value.slice(0, 10)
}

export function getIstScenarioClock(now: Date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Kolkata',
    month: 'numeric',
    hour: 'numeric',
    hour12: false,
  }).formatToParts(now)
  const month = Number(parts.find((p) => p.type === 'month')?.value ?? 1)
  const rawHour = Number(parts.find((p) => p.type === 'hour')?.value ?? 0)
  const hour = rawHour === 24 ? 0 : rawHour
  return { month, hour, zoneLabel: 'IST' as const }
}

export function riskTone(value: string) {
  const normalized = value.toLowerCase()
  if (normalized === 'critical' || normalized === 'equipment failure' || normalized === 'lightning') {
    return 'border border-edge bg-statusCritBg text-statusCrit'
  }
  if (normalized === 'high' || normalized === 'warning' || normalized === 'overloading' || normalized === 'tree contact') {
    return 'border border-edge bg-statusWarnBg text-statusWarn'
  }
  if (normalized === 'medium' || normalized === 'watch' || normalized === 'moderate') {
    return 'border border-edge bg-statusInfoBg text-statusInfo'
  }
  return 'border border-edge bg-statusOkBg text-statusOk'
}
