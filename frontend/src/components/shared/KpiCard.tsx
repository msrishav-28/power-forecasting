interface KpiCardProps {
  label: string
  value: string
  delta?: string
  tone?: 'default' | 'signal' | 'stable'
}

export function KpiCard({ label, value, delta, tone = 'default' }: KpiCardProps) {
  const badgeClass =
    tone === 'signal'
      ? 'bg-statusWarnBg text-statusWarn'
      : tone === 'stable'
        ? 'bg-statusOkBg text-statusOk'
        : 'bg-inset text-inkSecondary'

  return (
    <article className="min-w-0 rounded-card border border-edge bg-panel p-4">
      <p className="font-mono text-eyebrow uppercase text-muted">{label}</p>
      <p className="mt-3 break-words text-metric font-semibold tabular-nums text-ink">{value}</p>
      {delta && (
        <span className={`mt-3 inline-block rounded-pill px-3 py-1 font-mono text-eyebrow tabular-nums ${badgeClass}`}>
          {delta}
        </span>
      )}
    </article>
  )
}
