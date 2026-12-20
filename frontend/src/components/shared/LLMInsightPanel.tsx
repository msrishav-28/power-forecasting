import { useMutation } from '@tanstack/react-query'
import { BrainCircuit, FileSearch, LoaderCircle } from 'lucide-react'
import { isAxiosError } from 'axios'
import { useEffect, useRef, useState } from 'react'

import { useAuth } from '../../hooks/use-auth'
import { useCapabilities } from '../../hooks/use-capabilities'
import { apiClient } from '../../api/client'
import type { InsightResponse, RagResponse } from '../../lib/contracts'
import { formatDateTime } from '../../lib/format'
import { SectionCard } from './SectionCard'

interface LlmInsightPanelProps {
  scope: 'asset' | 'grid' | 'corridor'
  subjectKey?: string
  title: string
  context: Record<string, unknown>
  prompt: string
}

function RequestError({ error, retry }: { error: Error; retry: () => void }) {
  const { openAuthDialog, username } = useAuth()
  const status = isAxiosError(error) ? error.response?.status : undefined
  const needsLogin = status === 401 && !username
  const message = needsLogin ? 'Operator sign-in required.' : status
    ? `Request failed (HTTP ${status}).`
    : !navigator.onLine ? 'You are offline. Reconnect and try again.' : 'Could not reach the service. Check your connection.'

  return (
    <div role="alert" className="rounded-card border border-edge bg-statusCritBg p-3 text-small text-statusCrit">
      <p>{message}</p>
      <button type="button" onClick={needsLogin ? openAuthDialog : retry} className="min-h-11 font-semibold underline">
        {needsLogin ? 'Sign in' : 'Retry'}
      </button>
    </div>
  )
}

export function LLMInsightPanel(props: LlmInsightPanelProps) {
  const subject = props.subjectKey ?? props.context.assetId ?? props.context.segmentId ?? ''
  return <SubjectPanel key={`${props.scope}:${String(subject)}`} {...props} />
}

function SubjectPanel({ scope, title, context, prompt }: LlmInsightPanelProps) {
  const { data: capabilities } = useCapabilities()
  const controller = useRef<AbortController | null>(null)
  useEffect(() => {
    const requests = new AbortController()
    controller.current = requests
    return () => requests.abort()
  }, [])

  const button = 'mt-3 inline-flex min-h-11 items-center gap-2 rounded-control bg-accent px-3 text-small font-medium text-accentInk hover:bg-accentHover disabled:opacity-60'
  const result = 'mt-3 break-words rounded-card border border-edge bg-inset p-3 text-small'
  const [question, setQuestion] = useState('')

  const insightMutation = useMutation({
    networkMode: 'always',
    mutationFn: async () => {
      const response = await apiClient.post<InsightResponse>('/api/llm/insight', {
        scope,
        context,
        prompt,
      }, { signal: controller.current?.signal })
      return response.data
    },
  })

  const ragMutation = useMutation({
    networkMode: 'always',
    mutationFn: async (query: string) => {
      const response = await apiClient.post<RagResponse>('/api/chat/rag', {
        question: query,
      }, { signal: controller.current?.signal })
      return response.data
    },
  })

  return (
    <SectionCard title={title} eyebrow="AI Copilot">
      {/* Block 1 — Operator brief */}
      <div>
        <p className="text-small leading-6 text-muted">
          Generate a brief for the current selection. Snapshot data remains available if the service is offline.
        </p>
        <button
          type="button"
          onClick={() => insightMutation.mutate()}
          disabled={insightMutation.isPending}
          className={button}
        >
          {insightMutation.isPending ? (
            <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden />
          ) : (
            <BrainCircuit className="h-4 w-4" aria-hidden />
          )}
          Generate operator brief
        </button>
        <div aria-live="polite" className={result}>
          {insightMutation.isPending ? (
            <div className="flex items-center gap-3 text-small text-muted">
              <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden />
              Requesting live insight...
            </div>
          ) : insightMutation.isError ? (
            <RequestError error={insightMutation.error} retry={() => insightMutation.mutate()} />
          ) : insightMutation.data ? (
            <div className="space-y-3">
              <p className="whitespace-pre-wrap text-small leading-6 text-ink">{insightMutation.data.text}</p>
              {insightMutation.data.degraded && (
                <span className="inline-block rounded-pill bg-panel px-3 py-1 font-mono text-eyebrow uppercase">
                  Offline / rule fallback
                </span>
              )}
              <p className="text-eyebrow font-mono uppercase tabular-nums text-muted">
                {insightMutation.data.cached ? 'Served from cache' : 'Fresh response'}
                {insightMutation.data.expires_at && ' until ' + formatDateTime(insightMutation.data.expires_at)}
              </p>
            </div>
          ) : (
            <p className="text-small leading-6 text-muted">
              Your operator brief will appear here.
            </p>
          )}
        </div>
      </div>

      {/* Hairline divider */}
      <div className="my-6 border-t border-edge" aria-hidden />

      {/* Block 2 — Document Q&A */}
      <div>
        <p className="font-mono text-eyebrow uppercase text-muted">Document Q&amp;A</p>
        <h4 className="mt-1 text-h3 font-semibold text-ink">Search indexed corpus</h4>
        {(ragMutation.data?.corpus_loaded === false || capabilities?.rag_corpus_enabled === false) && (
          <p role="status" className="mt-3 rounded-control bg-inset p-3 text-small text-ink">
            Document corpus not yet loaded — upload approved PDFs and run ingestion to enable cited Q&amp;A.
          </p>
        )}
        <textarea
          aria-label="Document question"
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          placeholder="Ask about a POWERGRID report, operating pattern, or maintenance guidance..."
          className="mt-3 min-h-[140px] w-full rounded-card border border-edge bg-panel p-4 text-small text-ink placeholder:text-muted"
        />
        <button
          type="button"
          onClick={() => ragMutation.mutate(question.trim())}
          disabled={ragMutation.isPending || !question.trim()}
          className={button}
        >
          {ragMutation.isPending ? (
            <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden />
          ) : (
            <FileSearch className="h-4 w-4" aria-hidden />
          )}
          Search indexed documents
        </button>
        <div aria-live="polite" className={result}>
          {ragMutation.isPending ? (
            <p className="flex items-center gap-2 text-muted">
              <LoaderCircle size={16} className="animate-spin" aria-hidden />
              Searching documents…
            </p>
          ) : ragMutation.isError ? (
            <RequestError error={ragMutation.error} retry={() => ragMutation.mutate(ragMutation.variables)} />
          ) : ragMutation.data ? (
            <div className="space-y-4">
              <p className="text-small leading-6 text-ink whitespace-pre-wrap">{ragMutation.data.answer}</p>
              {ragMutation.data.citations.length ? (
                <div className="space-y-2">
                  <p className="font-mono text-eyebrow uppercase text-muted">Citations</p>
                  {ragMutation.data.citations.map((citation, index) => (
                    <div key={`${citation.title}-${index}`} className="rounded-card border border-edge bg-panel p-3 text-small text-ink">
                      <div className="font-medium">{citation.title}</div>
                      <div className="mt-1 text-eyebrow font-mono uppercase text-muted">
                        {citation.source || 'Local indexed document'}
                        {citation.page != null ? ` · page ${citation.page}` : ''}
                        {citation.chunk != null ? ` · chunk ${citation.chunk}` : ''}
                      </div>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          ) : (
            <p className="text-small leading-6 text-muted">
              Answers and citations will appear here.
            </p>
          )}
        </div>
      </div>
    </SectionCard>
  )
}
