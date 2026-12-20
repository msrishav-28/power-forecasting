import { Link } from 'react-router-dom'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ChartGradients, GlassTooltip } from '../components/charts/ChartComponents'
import { areaGradientIds, chartAxis, chartGrid, chartPalette } from '../components/charts/ChartTheme'
import { PageHeader } from '../components/layout/PageHeader'
import { Skeleton } from '../components/layout/Skeleton'
import { KpiCard } from '../components/shared/KpiCard'
import { SectionCard } from '../components/shared/SectionCard'
import { useDashboardFilters } from '../hooks/use-dashboard-filters'
import {
  useAssetsSnapshot,
  useMetaSnapshot,
  useCorridorsSnapshot,
  useGridSnapshot,
} from '../hooks/use-snapshots'
import { formatNumber, riskTone } from '../lib/format'

const button = 'min-h-11 rounded-control bg-accent px-4 font-semibold text-accentInk hover:bg-accentHover'
export function SnapshotError({ retry }: { retry: () => void }) {
  return (
    <section role="alert" className="space-y-3 rounded-card border border-edge bg-statusCritBg p-4">
      <p>Unable to load dashboard data.</p>
      <button type="button" className={button} onClick={retry}>
        Retry
      </button>
    </section>
  )
}
export function EmptyState({ reset }: { reset: () => void }) {
  return (
    <section className="space-y-3 rounded-card border border-edge bg-panel p-4">
      <p role="status">No records match the selected filters.</p>
      <button type="button" className={button} onClick={reset}>
        Reset filters
      </button>
    </section>
  )
}

export function OverviewPage() {
  const { filters, resetFilters, defaultRange } = useDashboardFilters()
  const metaQuery = useMetaSnapshot()
  const fleetQuery = useAssetsSnapshot()
  const gridQuery = useGridSnapshot()
  const corridorsQuery = useCorridorsSnapshot()
  const queries = [metaQuery, fleetQuery, gridQuery, corridorsQuery]
  if (queries.some((q) => q.isError))
    return (
      <SnapshotError
        retry={() =>
          queries.forEach((q) => {
            if (q.isError) void q.refetch()
          })
        }
      />
    )
  const { data: meta } = metaQuery
  const { data: grid } = gridQuery
  const { data: fleet } = fleetQuery
  const { data: corridors } = corridorsQuery
  if (!meta || !grid || !fleet || !corridors) return <Skeleton variant="page" />
  const { states, voltageLevel, startDate, endDate } = filters
  const matches = (state: string, kv: number) =>
    states.some((s) => state.split('-').includes(s)) && (voltageLevel === 'All' || voltageLevel === kv)
  const inRange = (date: string) =>
    (!startDate || date.slice(0, 10) >= startDate) && (!endDate || date.slice(0, 10) <= endDate)
  const inMonth = (date: string) =>
    (!startDate || date.slice(0, 7) >= startDate.slice(0, 7)) &&
    (!endDate || date.slice(0, 7) <= endDate.slice(0, 7))
  const assets = fleet.assets.filter(
    (a) => matches(a.state, a.voltageKv) && a.history.some((h) => inRange(h.date)),
  )
  const segments = corridors.segments.filter(
    (s) => matches(s.states, s.voltageKv) && s.history.some((h) => inMonth(h.month)),
  )
  const alerts = corridors.alerts.filter((a) =>
    segments.some((s) => s.segmentId === a.segmentId && inMonth(s.history[s.history.length - 1].month)),
  )
  const outages = grid.outageFeed.filter((o) => matches(o.state, o.voltageKv) && inRange(o.timestamp))
  const regional = states.length === meta.filters.states.length && voltageLevel === 'All'
  const actuals = regional ? grid.loadHistory.filter((p) => inRange(p.date)) : []
  const forecast = regional
    ? grid.loadForecast.filter(
        (p) =>
          (!startDate || p.date.slice(0, 10) >= startDate) &&
          (!endDate || endDate >= defaultRange.end || inRange(p.date)),
      )
    : []
  const daily = new Map<string, number[]>()
  for (const asset of assets)
    for (const point of asset.history) {
      if (!inRange(point.date)) continue
      const values = daily.get(point.date) ?? []
      values.push(point.value)
      daily.set(point.date, values)
    }
  const health = [...daily]
    .sort()
    .map(([date, values]) => ({ date, health: values.reduce((sum, v) => sum + v, 0) / values.length }))
  const showDemand = actuals.length + forecast.length > 0
  const series = showDemand ? [...actuals, ...forecast] : health
  if (!series.length && !segments.length && !outages.length)
    return <EmptyState reset={() => resetFilters(meta)} />
  const feed = [
    ...outages.map((o) => ({
      id: o.lineId,
      detail: o.rootCause + ' · ' + o.state + ' · ' + o.timestamp.slice(0, 10),
      risk: o.rootCause,
    })),
    ...alerts.map((a) => ({ id: a.segmentId, detail: a.recommendedAction, risk: a.riskLabel })),
  ]
  const latest = actuals.at(-1)
  return (
    <div className="space-y-4 text-small tabular-nums">
      <PageHeader eyebrow="Eastern Region I" title="Operations overview" lastUpdated={meta.generatedAt} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label={latest ? 'Latest demand' : 'Mean health'}
          value={
            latest
              ? formatNumber(latest.actualMw, ' MW')
              : health.length
                ? formatNumber(health[health.length - 1].health, ' / 100')
                : 'Unavailable'
          }
        />
        <KpiCard
          label="Fleet"
          value={String(assets.length)}
          delta={assets.filter((a) => a.status === 'critical').length + ' critical now'}
        />
        <KpiCard label="Outage events" value={String(outages.length)} delta="Filtered feed" />
        <KpiCard
          label="Corridor alerts"
          value={String(alerts.length)}
          delta={segments.length + ' segments'}
          tone={alerts.length ? 'signal' : 'stable'}
        />
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        <SectionCard
          title={showDemand ? 'Regional demand · MW' : 'Mean fleet health'}
          eyebrow={showDemand ? 'Actuals / dashed forecast' : 'Daily observations'}
          action={
            <Link className="inline-flex min-h-11 items-center text-accent" to="/dashboard/grid">
              Grid operations ↗
            </Link>
          }
        >
          {series.length ? (
            <ResponsiveContainer width="100%" height={280}>
              <AreaChart data={[...series]}>
                <ChartGradients />
                <CartesianGrid {...chartGrid} />
                <XAxis {...chartAxis} dataKey="date" tickFormatter={(v) => String(v).slice(5, 10)} />
                <YAxis {...chartAxis} />
                <Tooltip content={<GlassTooltip unit={showDemand ? ' MW' : ''} />} />
                <Area
                  dataKey={showDemand ? 'actualMw' : 'health'}
                  name={showDemand ? 'Actuals' : 'Health'}
                  dot={series.length === 1}
                  stroke={chartPalette.primary}
                  fill={`url(#${areaGradientIds.primary})`}
                />
                {showDemand && (
                  <Area
                    dataKey="forecastMw"
                    name="Forecast"
                    strokeDasharray="6 4"
                    dot
                    stroke={chartPalette.warn}
                    fill={`url(#${areaGradientIds.warn})`}
                  />
                )}
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <p>No readings in range.</p>
          )}
        </SectionCard>
        <SectionCard title="Recent alerts" eyebrow="Outages and corridor risk">
          {!feed.length && <p>No alerts in range.</p>}
          <ul className="max-h-72 space-y-2 overflow-auto">
            {feed.map((a, i) => (
              <li
                key={a.id + i}
                className="flex flex-wrap items-center justify-between gap-2 rounded-control bg-inset p-3"
              >
                <span>
                  <strong>{a.id}</strong> · {a.detail}
                </span>
                <span className={`rounded-pill px-2 py-1 ${riskTone(a.risk)}`}>{a.risk}</span>
              </li>
            ))}
          </ul>
        </SectionCard>
        {[
          {
            title: 'Fleet snapshot',
            path: 'assets',
            rows: assets.map((a) => a.assetId + ' · ' + a.state + ' · ' + a.voltageKv + ' kV · ' + a.status),
          },
          {
            title: 'Corridor snapshot',
            path: 'corridors',
            rows: segments.map(
              (s) => s.segmentId + ' · ' + s.states + ' · ' + s.voltageKv + ' kV · ' + s.riskLabel,
            ),
          },
        ].map((group) => (
          <SectionCard
            key={group.path}
            title={group.title}
            eyebrow="Current risk · coverage in range"
            action={
              <Link className="inline-flex min-h-11 items-center text-accent" to={'/dashboard/' + group.path}>
                Inspect {group.path} ↗
              </Link>
            }
          >
            {!group.rows.length && <p>No matching records.</p>}
            <ul className="max-h-52 overflow-auto">
              {group.rows.map((row) => (
                <li key={row} className="border-b border-edge py-3">
                  {row}
                </li>
              ))}
            </ul>
          </SectionCard>
        ))}
      </div>
    </div>
  )
}
