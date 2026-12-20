import { useState } from 'react'
import { useCapabilities } from '../../hooks/use-capabilities'
import { ModelSection, PredictionAction } from '../module1/LiveAssetModelPanel'
import { apiClient } from '../../api/client'
import type { DllPredictionResponse, GridSnapshot, LoadForecastResponse, OutageCauseResponse } from '../../lib/contracts'
import { getIstScenarioClock, formatNumber } from '../../lib/format'
import { Select } from '../shared/Select'
import { SectionCard } from '../shared/SectionCard'

function forecast(signal: AbortSignal) {
  return apiClient.get<LoadForecastResponse>('/api/forecast/load', {
    params: { region: 'ER-I', horizon: 7 },
    signal,
  })
}

export function LiveGridModelPanel({ grid }: { grid: GridSnapshot }) {
  const { data: capabilities } = useCapabilities()
  const [length, setLength] = useState('120')
  const [dllVoltage, setDllVoltage] = useState('400')
  const dll = {
    ambient_temp: grid.weather.temperatureC,
    wind_speed: grid.weather.windSpeedMs,
    solar_radiation: grid.weather.solarRadiationWm2,
    line_length_km: Number(length),
    voltage_kv: Number(dllVoltage),
  }
  const validDll = Object.values(dll).every(Number.isFinite) && dll.line_length_km >= 1 && dll.line_length_km <= 1500
  const [clock] = useState(() => getIstScenarioClock())
  const [age, setAge] = useState('12')
  const [load, setLoad] = useState('82')
  const [voltage, setVoltage] = useState('400')
  const scenario = {
    hour_of_day: clock.hour,
    month: clock.month,
    wind_speed: grid.weather.windSpeedMs,
    rainfall_mm: grid.weather.rainfallMm,
    temperature: grid.weather.temperatureC,
    load_pct: Number(load),
    line_age_years: Number(age),
    voltage_kv: Number(voltage),
  }
  const valid =
    load.trim() &&
    age.trim() &&
    Object.values(scenario).every(Number.isFinite) &&
    Number(load) >= 10 &&
    Number(load) <= 130 &&
    Number.isInteger(Number(age)) &&
    Number(age) >= 1 &&
    Number(age) <= 60 &&
    ['220', '400', '765'].includes(voltage)
  const field = 'mt-1 w-full min-h-11 rounded-control border border-edgeStrong bg-inset px-3 text-ink'
  return (
    <SectionCard title="Live grid models" eyebrow="ER-I">
      <PredictionAction label="Refresh 7-day forecast" request={forecast}>
        {(data) => {
          const peak = data.forecast
            .filter((p) => Number.isFinite(p.forecastMw))
            .sort((a, b) => b.forecastMw - a.forecastMw)[0]
          return (
            <strong>
              {peak
                ? 'Peak · ' + formatNumber(peak.forecastMw, ' MW') + ' · ' + peak.date.slice(0, 10)
                : 'No forecast available'}
            </strong>
          )
        }}
      </PredictionAction>
      <fieldset className="space-y-3 text-small tabular-nums">
        <legend className="rounded-pill bg-inset px-3 py-1 font-mono">
          Month {clock.month} · {String(clock.hour).padStart(2, '0')}:00 IST
        </legend>
        <label className="block">
          Scenario load (%)
          <input
            className={field}
            type="number"
            required
            min={10}
            max={130}
            step="any"
            value={load}
            onChange={(e) => setLoad(e.target.value)}
          />
        </label>
        <label className="block">
          Line age (years)
          <input
            className={field}
            type="number"
            required
            min={1}
            max={60}
            value={age}
            onChange={(e) => setAge(e.target.value)}
          />
        </label>
        <Select
          label="Voltage class"
          value={voltage}
          options={[220, 400, 765].map((v) => ({ value: String(v), label: `${v} kV` }))}
          onChange={setVoltage}
          triggerClassName="h-11"
        />
      </fieldset>
      <PredictionAction
        key={JSON.stringify(scenario)}
        label="Classify outage scenario"
        invalid={
          valid ? undefined : 'Enter 10–130% load and 1–60 whole years. Weather readings are required.'
        }
        request={(signal) =>
          apiClient.post<OutageCauseResponse>('/api/predict/outage-cause', scenario, { signal })
        }
      >
        {(data) => (
          <>
            <strong>{data.predicted_cause}</strong>
            {data.top_candidates.map((c) => (
              <p key={c.label}>
                {c.label} ·{' '}
                {Number.isFinite(c.probability) ? Math.round(c.probability * 100) + '%' : 'Unavailable'}
              </p>
            ))}
          </>
        )}
      </PredictionAction>
      <ModelSection title="Dynamic Line Loading (DLL)" model={capabilities?.models?.dll}
        snapshot="Snapshot DLL values remain active.">
        <label className="block">Line length (km)
          <input className={field} type="number" required min={1} max={1500} step="any"
            value={length} onChange={event => setLength(event.target.value)} />
        </label>
        <Select label="DLL voltage" value={dllVoltage} onChange={setDllVoltage} triggerClassName="h-11"
          options={[220, 400, 765].map(v => ({ value: String(v), label: String(v) + ' kV' }))} />
        <PredictionAction key={JSON.stringify(dll)} label="Run DLL"
          invalid={validDll ? undefined : 'Enter a line length of 1–1500 km. Weather readings are required.'}
          request={signal => apiClient.post<DllPredictionResponse>('/api/predict/dll', dll, { signal })}>
          {data => <p className="font-semibold">Utilization · {data.dll_utilization_pct.toFixed(1)}%</p>}
        </PredictionAction>
      </ModelSection>
    </SectionCard>
  )
}
