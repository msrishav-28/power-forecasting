import { useEffect, useRef, useState, type ReactNode } from 'react'
import { isAxiosError } from 'axios'
import { useAuth } from '../../hooks/use-auth'
import type { CapabilitiesResponse } from '../../lib/contracts'
import { apiClient } from '../../api/client'
import type { AnomalyPredictionResponse, AssetCard, RulPredictionResponse } from '../../lib/contracts'
import { formatDateTime, riskTone } from '../../lib/format'
import { SectionCard } from '../shared/SectionCard'

interface PredictionProps<T> {
  label: string
  request: (signal: AbortSignal) => Promise<{ data: T }>
  children: (data: T) => ReactNode
  invalid?: string
}

export function PredictionAction<T extends { timestamp: string; severity?: string; confidence?: number }>({
  label,
  request,
  children,
  invalid,
}: PredictionProps<T>) {
  const controller = useRef<AbortController | null>(null)
  const [pending, setPending] = useState(false)
  const [failure, setFailure] = useState<unknown>(null)
  const [result, setResult] = useState<T>()
  useEffect(() => () => controller.current?.abort(), [])
  async function run() {
    if (invalid) return
    controller.current?.abort()
    const next = new AbortController()
    controller.current = next
    setPending(true)
    setFailure(null)
    setResult(undefined)
    try {
      const { data } = await request(next.signal)
      if (!next.signal.aborted) setResult(data)
    } catch (error) {
      if (!next.signal.aborted && !(error instanceof Error && error.name === 'AbortError')) setFailure(error)
    } finally {
      if (!next.signal.aborted) setPending(false)
    }
  }
  return (
    <div className="space-y-2 break-words text-small tabular-nums">
      <button
        type="button"
        disabled={pending || !!invalid}
        aria-busy={pending}
        onClick={run}
        className="min-h-11 w-full rounded-control bg-accent px-3 font-semibold text-accentInk hover:bg-accentHover disabled:opacity-60"
      >
        {pending ? 'Running…' : label}
      </button>
      {invalid && <p role="alert">{invalid}</p>}
      {failure != null && (
        <PredictionError error={failure} label={label} retry={run} dismiss={() => setFailure(null)} />
      )}
      <div aria-live="polite">
        {result && (
          <div className="space-y-2 rounded-card border border-edge bg-inset p-3">
            {result.severity && <span className={`inline-block rounded-pill px-2 py-1 ${riskTone(result.severity)}`}>
              {result.severity}
            </span>}
            {children(result)}
            <p className="text-muted">
              {result.confidence != null && Number.isFinite(result.confidence) && Math.round(result.confidence * 100) + '% confidence · '}
              {formatDateTime(result.timestamp)}
            </p>
          </div>
        )}
      </div>
    </div>
  )
}

export function LiveAssetModelPanel({ asset }: { asset: AssetCard }) {
  const payload = { asset_id: asset.assetId }
  return (
    <SectionCard key={asset.assetId} title="Live asset models" eyebrow={asset.assetId}>
      <PredictionAction
        label="Refresh RUL"
        request={(signal) => apiClient.post<RulPredictionResponse>('/api/predict/rul', payload, { signal })}
      >
        {(data) => (
          <strong>
            Remaining life ·{' '}
            {Number.isFinite(data.rul_days) ? Math.round(data.rul_days) + ' days' : 'Unavailable'}
          </strong>
        )}
      </PredictionAction>
      <PredictionAction
        label="Re-run anomaly scan"
        request={(signal) =>
          apiClient.post<AnomalyPredictionResponse>('/api/predict/anomaly', payload, { signal })
        }
      >
        {(data) => (
          <>
            <strong>{data.is_detected ? 'Anomaly detected' : 'No anomaly detected'}</strong>
            {[
              ['Score', data.score],
              ['Threshold', data.threshold],
              ...data.drivers.map((d) => [d.feature, d.score] as const),
            ].map(([name, value]) => (
              <p key={name}>
                {name} ·{' '}
                {typeof value === 'number' && Number.isFinite(value) ? value.toFixed(3) : 'Unavailable'}
              </p>
            ))}
          </>
        )}
      </PredictionAction>
    </SectionCard>
  )
}

function PredictionError({ error, label, retry, dismiss }: {
  error: unknown
  label: string
  retry: () => void
  dismiss: () => void
}) {
  const { openAuthDialog, username } = useAuth()
  const response = isAxiosError(error) ? error.response : undefined
  const status = response?.status
  const delay = response?.headers?.['retry-after'] ?? response?.headers?.['Retry-After']
  let message = label + ' failed. Check the service connection.'
  if (status === 401) message = username ? 'Signed in. Retry the prediction.' : 'Operator sign-in required for live predictions.'
  if (status === 429) message = 'Too many requests. ' + (delay ? 'Retry after ' + delay + (/^\d+$/.test(delay) ? ' seconds.' : '.') : 'Try again later.')
  if (status === 503) message = 'Live model paused or unavailable. Snapshot values remain available.'
  const needsLogin = status === 401 && !username
  return (
    <div role="alert" className="rounded-control bg-statusCritBg p-3 text-ink">
      {message}
      <div className="flex gap-4 font-semibold underline">
        <button type="button" className="min-h-11" onClick={needsLogin ? openAuthDialog : retry}>
          {needsLogin ? 'Sign in' : 'Retry'}
        </button>
        <button type="button" className="min-h-11" onClick={dismiss}>Dismiss</button>
      </div>
    </div>
  )
}

export function ModelSection({ title, model, snapshot, children }: {
  title: string
  model?: CapabilitiesResponse['models'][string]
  snapshot: string
  children: ReactNode
}) {
  return (
    <section className="space-y-3 border-t border-edge pt-4 text-small tabular-nums">
      <h4 className="text-h3 font-semibold">{title}</h4>
      <span className="inline-block rounded-pill bg-inset px-3 py-1 font-mono text-eyebrow uppercase">
        {model?.loaded === false ? 'Paused (Core / <=768 MB RAM)' : model?.loaded ? 'Active' : 'Status unknown'}
      </span>
      {model?.loaded === false ? <p className="text-muted">{model.reason} {snapshot}</p> : children}
    </section>
  )
}
