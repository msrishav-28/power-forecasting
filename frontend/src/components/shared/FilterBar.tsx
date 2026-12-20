import type { MetaSnapshot } from '../../lib/contracts'
import { useDashboardFilters } from '../../hooks/use-dashboard-filters'
import { toDateInputValue } from '../../lib/format'
import { Select } from './Select'

export function FilterBar({ meta }: { meta: MetaSnapshot }) {
  const { filters, setDateRange, setVoltageLevel, toggleState, resetFilters } = useDashboardFilters()

  const voltageOptions = [
    { value: 'All', label: 'All levels' },
    ...meta.filters.voltageLevels.map((voltage) => ({
      value: String(voltage),
      label: `${voltage} kV`,
    })),
  ]

  return (
    <section aria-label="Dashboard filters" className="rounded-panel border border-edge bg-panel p-4">
      <div className="flex flex-col gap-3 xl:flex-row xl:items-end xl:justify-between">
        <div className="grid flex-1 gap-3 sm:grid-cols-3">
          <label className="flex flex-col gap-2">
            <span className="block text-small font-medium text-ink">Start date</span>
            <input
              type="date"
              max={toDateInputValue(filters.endDate)}
              value={toDateInputValue(filters.startDate)}
              onChange={(event) => setDateRange(event.target.value, filters.endDate)}
              className="h-[38px] w-full min-w-0 rounded-control border border-edgeStrong bg-inset px-3 text-small tabular-nums text-ink max-sm:h-11"
            />
          </label>
          <label className="flex flex-col gap-2">
            <span className="block text-small font-medium text-ink">End date</span>
            <input
              type="date"
              value={toDateInputValue(filters.endDate)}
              min={toDateInputValue(filters.startDate)}
              onChange={(event) => setDateRange(filters.startDate, event.target.value)}
              className="h-[38px] w-full min-w-0 rounded-control border border-edgeStrong bg-inset px-3 text-small tabular-nums text-ink max-sm:h-11"
            />
          </label>
          <Select
            label="Voltage"
            value={String(filters.voltageLevel)}
            options={voltageOptions}
            onChange={(nextValue) => setVoltageLevel(nextValue === 'All' ? 'All' : Number(nextValue))}
          />
        </div>
        <button
          type="button"
          onClick={() => resetFilters(meta)}
          className="inline-flex h-[38px] items-center justify-center rounded-control border border-edgeStrong px-3 text-small font-medium hover:bg-inset max-sm:h-11"
        >
          Reset filters
        </button>
      </div>

      <div role="group" aria-label="States" className="mt-3 flex flex-wrap gap-2">
        {meta.filters.states.map((state) => {
          const active = filters.states.includes(state)
          return (
            <button
              key={state}
              aria-pressed={active}
              type="button"
              onClick={() => toggleState(state)}
              className={`min-h-[38px] rounded-control border px-3 text-small font-medium transition-colors max-sm:min-h-11 ${
                active ? 'border-accent bg-accent text-accentInk' : 'border-edgeStrong bg-panel text-inkSecondary hover:bg-inset'
              }`}
            >
              {state}
            </button>
          )
        })}
      </div>
    </section>
  )
}
