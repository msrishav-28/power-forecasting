import { Skeleton } from '../components/layout/Skeleton'
import { EmptyState, SnapshotError } from './OverviewPage'
import {
  Area,
  AreaChart,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

import { ChartGradients, GlassTooltip } from '../components/charts/ChartComponents'
import { areaGradientIds, chartAxis, chartGrid, chartPalette } from '../components/charts/ChartTheme'
import { BentoCell } from '../components/layout/BentoCell'
import { BentoGrid } from '../components/layout/BentoGrid'
import { PageHeader } from '../components/layout/PageHeader'
import { RightRail } from '../components/layout/RightRail'
import { LiveGridModelPanel } from '../components/module2/LiveGridModelPanel'
import { OutageFeed } from '../components/module2/OutageFeed'
import { KpiCard } from '../components/shared/KpiCard'
import { LLMInsightPanel } from '../components/shared/LLMInsightPanel'
import { SectionCard } from '../components/shared/SectionCard'
import { useDashboardFilters } from '../hooks/use-dashboard-filters'
import { useGridSnapshot, useMetaSnapshot } from '../hooks/use-snapshots'
import { formatNumber, toDateInputValue } from '../lib/format'

const generationColors = [chartPalette.warn, chartPalette.primary, chartPalette.secondary]

export function GridPage() {
  const { filters, resetFilters, defaultRange } = useDashboardFilters()
  const gridQuery = useGridSnapshot()
  const metaQuery = useMetaSnapshot()
  if (gridQuery.isError || metaQuery.isError)
    return (
      <SnapshotError
        retry={() => {
          void gridQuery.refetch()
          void metaQuery.refetch()
        }}
      />
    )
  if (!gridQuery.data || !metaQuery.data) return <Skeleton variant="page" />
  const meta = metaQuery.data
  const grid = gridQuery.data

  const inRange = (date: string) =>
    (!filters.startDate || date >= filters.startDate) && (!filters.endDate || date <= filters.endDate)
  const includeForecast = !filters.endDate || filters.endDate >= defaultRange.end
  const loadSeries = [
    ...grid.loadHistory.filter((p) => inRange(p.date.slice(0, 10))),
    ...grid.loadForecast.filter((p) => {
      const date = p.date.slice(0, 10)
      return (!filters.startDate || date >= filters.startDate) && (includeForecast || inRange(date))
    }),
  ]
  const filteredOutages = grid.outageFeed.filter((item) => {
    const date = toDateInputValue(item.timestamp)
    const matchesState = filters.states.includes(item.state)
    const matchesVoltage = filters.voltageLevel === 'All' || item.voltageKv === filters.voltageLevel
    return matchesState && matchesVoltage && inRange(date)
  })

  if (!filters.states.length || (!loadSeries.length && !filteredOutages.length))
    return <EmptyState reset={() => resetFilters(meta)} />
  const buckets = new Map<string, number>()
  for (const item of filteredOutages) {
    const key = item.timestamp.slice(0, 7) + ' · ' + item.timestamp.slice(11, 13) + ':00 IST'
    buckets.set(key, (buckets.get(key) ?? 0) + 1)
  }
  const peak = Math.max(1, ...buckets.values())
  return (
    <div className="space-y-gutter tabular-nums break-words">
      <PageHeader
        eyebrow="Module 02 · System operations"
        title="Grid Operations"
        subtitle="Eastern Region load envelope, frequency, outage causes, and weather-conditioned stress."
        lastUpdated={meta.generatedAt}
      />

      <BentoGrid columns={{ base: 1, sm: 2, lg: 4 }}>
        <KpiCard
          label="Current Demand"
          value={`${formatNumber(grid.currentDemandMw)} MW`}
          delta={`${grid.demandDeltaMw} MW vs last interval`}
          tone="signal"
        />
        <KpiCard
          label="Grid Frequency"
          value={`${grid.gridFrequencyHz.toFixed(2)} Hz`}
          delta="ER-I live average"
        />
        <KpiCard
          label="Outages Today"
          value={String(grid.outagesToday)}
          delta={`${filteredOutages.length} visible in filter`}
        />
        <KpiCard
          label="Peak DLL"
          value={`${grid.peakDllPct}%`}
          delta={`${grid.weather.windSpeedMs} m/s wind`}
          tone={grid.peakDllPct > 85 ? 'signal' : 'stable'}
        />
      </BentoGrid>

      <BentoGrid columns={{ base: 1, xl: 12 }}>
        <BentoCell colSpan={{ base: 1, xl: 8 }}>
          <SectionCard title="ER-I load envelope" eyebrow="Regional MW · solid actuals / dashed forecast">
            <div className="h-[360px]">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={loadSeries}>
                  <ChartGradients />
                  <CartesianGrid {...chartGrid} />
                  <XAxis dataKey="date" {...chartAxis} />
                  <YAxis {...chartAxis} />
                  <Tooltip content={<GlassTooltip unit=" MW" />} />
                  <Area
                    type="monotone"
                    dataKey="upperMw"
                    fill={`url(#${areaGradientIds.warn})`}
                    stroke="none"
                  />
                  <Area
                    type="monotone"
                    dataKey="lowerMw"
                    fill={`url(#${areaGradientIds.secondary})`}
                    stroke="none"
                  />
                  <Line
                    dataKey="actualMw"
                    name="Actuals"
                    stroke={chartPalette.secondary}
                    strokeWidth={2.5}
                    dot
                  />
                  <Line
                    type="monotone"
                    dataKey="forecastMw"
                    name="Forecast"
                    strokeDasharray="6 4"
                    stroke={chartPalette.warn}
                    strokeWidth={2.5}
                    dot
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </SectionCard>
        </BentoCell>

        <BentoCell colSpan={{ base: 1, xl: 4 }}>
          <RightRail
            predictions={<LiveGridModelPanel grid={grid} />}
            copilot={
              <LLMInsightPanel
                scope="grid"
                subjectKey={JSON.stringify(filters)}
                title="Grid operations brief"
                prompt="Summarize the load forecast, outage pattern, and DLL context for ER-I operations planning."
                context={{
                  currentDemandMw: grid.currentDemandMw,
                  demandDeltaMw: grid.demandDeltaMw,
                  gridFrequencyHz: grid.gridFrequencyHz,
                  peakDllPct: grid.peakDllPct,
                  outageFeed: filteredOutages,
                  loadSeries,
                  weather: grid.weather,
                }}
              />
            }
          />
        </BentoCell>
      </BentoGrid>

      <BentoGrid columns={{ base: 1, xl: 2 }}>
        <SectionCard title="Recent outage root causes" eyebrow="Filtered feed">
          <OutageFeed items={filteredOutages} />
        </SectionCard>

        <SectionCard title="Generation mix" eyebrow="Current dispatch">
          {grid.generationMix.map((entry, index) => (
            <div key={entry.source}>
              <p className="flex flex-wrap justify-between gap-2 text-small">
                {entry.source}
                <strong>
                  {formatNumber(entry.mw, ' MW')} · {entry.pct}%
                </strong>
              </p>
              <div className="mt-2 h-3 rounded-control bg-inset">
                <div
                  className="h-full rounded-control"
                  style={{
                    width: entry.pct + '%',
                    backgroundColor: generationColors[index % generationColors.length],
                  }}
                />
              </div>
            </div>
          ))}
        </SectionCard>
      </BentoGrid>

      <SectionCard title="Outages by month and hour" eyebrow="Filtered events · IST">
        <div className="grid gap-2 sm:grid-cols-3">
          {!buckets.size && <p>No events in this range.</p>}
          {[...buckets].sort().map(([period, count]) => (
            <div
              key={period}
              className="rounded-control border border-edge p-3 text-small"
              style={{
                backgroundColor: `color-mix(in srgb, var(--chart-2) ${(count / peak) * 32}%, var(--bg-panel))`,
              }}
            >
              {period}
              <strong className="block">
                {count} outage{count === 1 ? '' : 's'}
              </strong>
            </div>
          ))}
        </div>
      </SectionCard>
      <SectionCard title="Failure pattern heatmap" eyebrow="Regional · root cause vs age group">
        <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
          {grid.failureHeatmap.map((cell) => (
            <div
              key={`${cell.rootCause}-${cell.ageGroup}`}
              className="rounded-card p-4 text-small "
              style={{
                backgroundColor: `color-mix(in srgb, var(--chart-2) ${8 + cell.ratio * 32}%, var(--bg-panel))`,
              }}
            >
              <p className="font-medium text-ink">{cell.rootCause}</p>
              <p className="mt-1 text-muted">{cell.ageGroup}</p>
              <p className="mt-4 text-h2 font-semibold text-ink">{cell.count}</p>
            </div>
          ))}
        </div>
      </SectionCard>

      <SectionCard title="Weather-conditioned stress signals" eyebrow="Ambient context">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-card border border-edge bg-inset p-4 ">
            <p className="text-small text-muted">Temperature</p>
            <p className="mt-2 font-semibold text-ink">{grid.weather.temperatureC} deg C</p>
          </div>
          <div className="rounded-card border border-edge bg-inset p-4 ">
            <p className="text-small text-muted">Wind speed</p>
            <p className="mt-2 font-semibold text-ink">{grid.weather.windSpeedMs} m/s</p>
          </div>
          <div className="rounded-card border border-edge bg-inset p-4 ">
            <p className="text-small text-muted">Solar radiation</p>
            <p className="mt-2 font-semibold text-ink">{grid.weather.solarRadiationWm2} W/m2</p>
          </div>
          <div className="rounded-card border border-edge bg-inset p-4 ">
            <p className="text-small text-muted">Rainfall</p>
            <p className="mt-2 font-semibold text-ink">{grid.weather.rainfallMm} mm</p>
          </div>
        </div>
        <div className="mt-5 h-[280px]">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={grid.causeDistribution}>
              <CartesianGrid {...chartGrid} />
              <XAxis dataKey="cause" {...chartAxis} />
              <YAxis {...chartAxis} />
              <Tooltip content={<GlassTooltip />} />
              <Area
                type="monotone"
                dataKey="count"
                stroke={chartPalette.primary}
                fill={`url(#${areaGradientIds.primary})`}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </SectionCard>
    </div>
  )
}
