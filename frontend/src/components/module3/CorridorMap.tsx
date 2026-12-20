import { useEffect, useState } from 'react'
import { MapContainer, Polyline, TileLayer, useMap } from 'react-leaflet'
import { useTheme } from '../../hooks/use-theme'
import type { CorridorSegment } from '../../lib/contracts'
interface CorridorMapProps {
  segments: CorridorSegment[]
  selectedSegmentId: string | null
  onSelect: (segmentId: string) => void
}

export function CorridorMap({ segments, selectedSegmentId, onSelect }: CorridorMapProps) {
  const { theme } = useTheme()
  return (
    <MapView
      key={theme}
      theme={theme}
      segments={segments}
      selectedSegmentId={selectedSegmentId}
      onSelect={onSelect}
    />
  )
}

const tiers = {
  Low: { token: '--status-ok', dash: '' },
  Medium: { token: '--status-warn', dash: '8 6' },
  High: { token: '--status-crit', dash: '3 5' },
  Critical: { token: '--status-crit', dash: '3 5' },
}
function Frame({ segment }: { segment?: CorridorSegment }) {
  const map = useMap()
  useEffect(() => {
    if (segment?.geometry.length)
      map.fitBounds(segment.geometry, { padding: [32, 32], maxZoom: 8, animate: false })
  }, [map, segment])
  return null
}

function MapView({ theme, segments, selectedSegmentId, onSelect }: CorridorMapProps & { theme: string }) {
  const [offline, setOffline] = useState(false)
  const [colors, setColors] = useState<Record<string, string>>({})
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const style = getComputedStyle(document.documentElement)
      setColors(
        Object.fromEntries(
          Object.values(tiers).map(({ token }) => [token, style.getPropertyValue(token).trim()]),
        ),
      )
    })
    return () => cancelAnimationFrame(frame)
  }, [theme])
  const url =
    theme === 'dark'
      ? import.meta.env.VITE_MAP_TILE_DARK_URL ||
        'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}'
      : import.meta.env.VITE_MAP_TILE_LIGHT_URL ||
        'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}'
  return (
    <div className="space-y-3 text-small tabular-nums">
      {offline && (
        <p role="status" className="rounded-control bg-statusWarnBg p-3">
          Basemap tiles unavailable — displaying corridor geometry layer
        </p>
      )}
      <div className="relative isolate h-[320px] overflow-hidden rounded-card border border-edge bg-inset sm:h-[420px] lg:h-[520px]">
        <MapContainer
          center={[24.3, 86.3]}
          zoom={7}
          className="h-full w-full"
          style={{ background: 'var(--bg-inset)' }}
        >
          <Frame segment={segments.find((s) => s.segmentId === selectedSegmentId)} />
          {!offline && (
            <TileLayer
              url={url}
              maxZoom={16}
              attribution='Tiles &copy; Esri &mdash; Esri, DeLorme, NAVTEQ'
              eventHandlers={{ tileerror: () => setOffline(true) }}
            />
          )}
          {segments.map((s) => {
            const { token, dash } = tiers[s.riskLabel]
            return (
              <Polyline
                key={s.segmentId}
                positions={s.geometry}
                pathOptions={{
                  color: colors[token] || 'var(' + token + ')',
                  dashArray: dash,
                  lineCap: 'butt',
                  weight: (s.riskLabel === 'Critical' ? 6 : 4) + (selectedSegmentId === s.segmentId ? 3 : 0),
                }}
                eventHandlers={{ click: () => onSelect(s.segmentId) }}
              />
            )
          })}
        </MapContainer>
      </div>
      <div className="flex flex-wrap gap-3">
        <strong>Risk legend</strong>
        {Object.entries(tiers).map(([label, { token, dash }]) => (
          <span key={label} className="flex items-center gap-2">
            <svg aria-hidden width="36" height="10">
              <path
                d="M0 5H36"
                stroke={'var(' + token + ')'}
                strokeWidth={label === 'Critical' ? 6 : 4}
                strokeDasharray={dash || undefined}
              />
            </svg>
            {label}
          </span>
        ))}
      </div>
      <div
        role="group"
        aria-label="Select corridor"
        className="grid max-h-52 gap-2 overflow-auto p-1 sm:grid-cols-2"
      >
        {segments.map((s) => (
          <button
            type="button"
            key={s.segmentId}
            aria-pressed={s.segmentId === selectedSegmentId}
            onClick={() => onSelect(s.segmentId)}
            className="min-h-11 rounded-control border border-edgeStrong p-2 text-left hover:bg-inset aria-pressed:border-accent aria-pressed:bg-inset"
          >
            <strong>
              {s.segmentId} · {s.riskLabel}
            </strong>{' '}
            · {s.states} · {s.voltageKv}&nbsp;kV
          </button>
        ))}
      </div>
    </div>
  )
}
