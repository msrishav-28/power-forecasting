import { useCapabilities } from '../../hooks/use-capabilities'
import { ModelSection, PredictionAction } from '../module1/LiveAssetModelPanel'
import { apiClient } from '../../api/client'
import type { CorridorNdviForecastResponse, CorridorSegment, NdviRiskResponse } from '../../lib/contracts'
import { SectionCard } from '../shared/SectionCard'

export function LiveCorridorModelPanel({ segment }: { segment: CorridorSegment }) {
  const { data: capabilities } = useCapabilities()
  const inputs = {
    ndvi: segment.latestNdvi,
    ndvi_3m_delta: segment.delta3m,
    ndvi_6m_delta: segment.delta6m,
    ndvi_stddev: Math.abs(segment.delta6m) / 2 + 0.02,
    terrain_slope: segment.terrainSlope,
  }
  return (
    <SectionCard title="Live corridor scoring" eyebrow={segment.segmentId}>
      <PredictionAction
        key={segment.segmentId}
        label="Refresh NDVI risk"
        invalid={Object.values(inputs).every(Number.isFinite) ? undefined : 'Missing corridor measurements.'}
        request={(signal) =>
          apiClient.post<NdviRiskResponse>(
            '/api/predict/ndvi-risk',
            { segment_id: segment.segmentId, ...inputs },
            { signal },
          )
        }
      >
        {(data) => (
          <>
            <strong>{data.risk_label} risk</strong>
            <p>Threshold · {data.threshold_label}</p>
          </>
        )}
      </PredictionAction>
      <ModelSection title="Live 3-Month NDVI Forecast" model={capabilities?.models?.vegetation_forecast}
        snapshot="Snapshot NDVI projections remain available.">
        <PredictionAction key={segment.segmentId} label="Run NDVI forecast"
          request={signal => apiClient.get<CorridorNdviForecastResponse>('/api/forecast/corridor-ndvi', {
            params: { segment_id: segment.segmentId, horizon: 3 }, signal,
          })}>
          {data => (
            <dl>
              {data.forecast.map(point => (
                <div key={point.month} className="flex justify-between gap-3">
                  <dt>{point.month}</dt>
                  <dd className="font-semibold">{point.ndvi.toFixed(3)}</dd>
                </div>
              ))}
            </dl>
          )}
        </PredictionAction>
      </ModelSection>
    </SectionCard>
  )
}
