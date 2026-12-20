import { Search } from 'lucide-react'

import type { AssetCard } from '../../lib/contracts'
import { riskTone } from '../../lib/format'

interface AssetSelectorProps {
  assets: AssetCard[]
  search: string
  onSearchChange: (value: string) => void
  selectedAssetId: string | null
  onSelect: (assetId: string) => void
}

export function AssetSelector({
  assets,
  search,
  onSearchChange,
  selectedAssetId,
  onSelect,
}: AssetSelectorProps) {
  return (
    <section
      aria-label="Asset selector"
      className="rounded-card border border-edge bg-panel p-3 text-small tabular-nums"
    >
      <div className="flex items-center gap-2 rounded-control border border-edgeStrong bg-inset px-2">
        <Search size={16} aria-hidden />
        <input
          aria-label="Search assets"
          className="min-h-11 min-w-0 flex-1 bg-transparent"
          placeholder="ID, substation or state"
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
        />
        {search && (
          <button type="button" className="min-h-11 text-accent" onClick={() => onSearchChange('')}>
            Clear
          </button>
        )}
      </div>
      <div className="mt-3 max-h-80 space-y-2 overflow-auto p-1 lg:max-h-[680px]">
        {!assets.length && <p role="status">No assets match your search or filters.</p>}
        {assets.map((asset) => {
          const isSelected = asset.assetId === selectedAssetId
          const assetType =
            'assetType' in asset && typeof asset.assetType === 'string' ? asset.assetType : 'Transformer'
          return (
            <button
              type="button"
              key={asset.assetId}
              aria-pressed={isSelected}
              onClick={() => onSelect(asset.assetId)}
              className="w-full space-y-2 break-words rounded-control border border-edge p-3 text-left hover:bg-inset aria-pressed:border-accent aria-pressed:bg-inset"
            >
              <span className="flex flex-wrap items-center justify-between gap-2">
                <strong className="font-mono">{asset.assetId}</strong>
                <span className={`rounded-pill px-2 py-1 ${riskTone(asset.status)}`}>{asset.status}</span>
              </span>
              <span className="block">
                {assetType} · {asset.voltageKv} kV
              </span>
              <span className="block text-muted">
                {asset.substation} · {asset.state}
              </span>
              <span className="block">
                Health {asset.healthIndex} · RUL {Math.round(asset.rulDays)} d
              </span>
            </button>
          )
        })}
      </div>
    </section>
  )
}
