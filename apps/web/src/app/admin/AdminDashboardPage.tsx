import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { CheckCircle2, Gauge, Play, Radio, ShieldCheck } from 'lucide-react'
import { api, type ApiError } from '../../lib/api/client'
import { session } from '../../lib/auth/session'
import { formatOutcomeLabel, formatOvers } from '../../lib/utils/format'
import {
  MATCH_OUTCOMES,
  type MatchOutcome,
  type MatchSummary,
} from '../../lib/api/models'
import {
  ErrorState,
  PanelSkeleton,
  UnauthorizedState,
} from '../../components/ui/StateViews'

interface ProviderUsage {
  requests: number
  successes: number
  failures: number
  retries: number
  rateLimited: number
  promptTokens: number
  completionTokens: number
  totalTokens: number
}

interface AIUsage {
  scope: string
  resetOnRestart: boolean
  requestsPerMinute: { gemini: number; groq: number }
  providers: Partial<Record<'gemini' | 'groq', ProviderUsage>>
}

export function AdminDashboardPage() {
  const { role, token } = session()
  const [matchId, setMatchId] = useState('demo')
  const [outcome, setOutcome] = useState<MatchOutcome>('four')
  const [busy, setBusy] = useState(false)
  const [lastResult, setLastResult] = useState('')
  const [error, setError] = useState('')

  const matchesQuery = useQuery<{ matches: MatchSummary[] }>({
    queryKey: ['matches'],
    queryFn: () => api('matches'),
    refetchInterval: 5000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: 'always',
    enabled: role === 'admin',
  })
  const aiUsageQuery = useQuery<AIUsage>({
    queryKey: ['admin-ai-usage'],
    queryFn: () => api('admin/ai-usage', undefined, token),
    refetchInterval: 30000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: 'always',
    enabled: role === 'admin',
  })

  if (role !== 'admin') {
    return <UnauthorizedState />
  }

  async function commitDelivery(chosenOutcome: MatchOutcome = outcome) {
    setBusy(true)
    setError('')
    setLastResult('')
    try {
      const event = await api(
        `matches/${encodeURIComponent(matchId)}/simulate`,
        { outcome: chosenOutcome },
        token,
      )
      setLastResult(
        `Committed delivery #${event.seq} (${formatOutcomeLabel(chosenOutcome)}) · Score ${event.score.runs}/${event.score.wickets} (${event.score.overs} ov)`,
      )
      void matchesQuery.refetch()
    } catch (err) {
      setError((err as ApiError).message || 'Could not commit delivery.')
    } finally {
      setBusy(false)
    }
  }

  const activeMatch = matchesQuery.data?.matches.find((m) => m.id === matchId)

  return (
    <div id="admin-dashboard" className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="w-11 h-11 rounded-xl bg-primary-container text-secondary-container flex items-center justify-center shrink-0">
            <ShieldCheck className="w-6 h-6" aria-hidden="true" />
          </span>
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-ink">
              Admin Console
            </h1>
            <p className="text-xs sm:text-sm text-ink-muted">
              Deterministic delivery simulation &amp; live match control
            </p>
          </div>
        </div>
        <Link
          to={`/matches/${encodeURIComponent(matchId)}`}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-outline-variant bg-white text-sm font-semibold text-primary hover:bg-surface-low"
        >
          <Radio className="w-4 h-4 text-secondary" aria-hidden="true" />
          Open Live Feed
        </Link>
      </div>

      {/* Live Match Snapshot */}
      {activeMatch && (
        <div className="rounded-2xl bg-primary-container text-white p-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-secondary-fixed-dim">
              Active Target Match · {activeMatch.id}
            </p>
            <h2 className="font-display text-2xl font-bold mt-1">
              {activeMatch.home} vs {activeMatch.away}
            </h2>
          </div>
          <div className="text-left sm:text-right tabular-nums">
            <span className="block font-display text-4xl font-bold leading-none">
              {activeMatch.state.runs}/{activeMatch.state.wickets}
            </span>
            <span className="text-xs text-primary-fixed">
              {formatOvers(activeMatch.state.balls)} overs · Seq #
              {activeMatch.seq}
            </span>
          </div>
        </div>
      )}

      <section
        className="match-card space-y-4 p-6"
        aria-labelledby="ai-usage-heading"
      >
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-fixed text-on-primary-fixed">
            <Gauge className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h2
              id="ai-usage-heading"
              className="font-display text-lg font-semibold text-ink"
            >
              AI provider usage
            </h2>
            <p className="text-xs text-ink-muted">
              API process counters · limits are requests per minute
            </p>
          </div>
        </div>
        {aiUsageQuery.isPending ? (
          <PanelSkeleton rows={2} />
        ) : aiUsageQuery.isError ? (
          <ErrorState
            title="AI usage unavailable"
            description={aiUsageQuery.error.message}
            onRetry={() => void aiUsageQuery.refetch()}
          />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {(['gemini', 'groq'] as const).map((provider) => {
              const usage = aiUsageQuery.data.providers[provider]
              return (
                <article
                  key={provider}
                  className="rounded-xl border border-border-subtle bg-surface-low p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-semibold capitalize text-ink">
                      {provider}
                    </h3>
                    <span className="text-xs text-ink-muted">
                      {aiUsageQuery.data.requestsPerMinute[provider]} req/min
                    </span>
                  </div>
                  <dl className="mt-3 grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <dt className="text-ink-muted">Requests</dt>
                      <dd className="font-semibold text-ink">
                        {usage?.requests ?? 0}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-ink-muted">Failures / 429s</dt>
                      <dd className="font-semibold text-ink">
                        {usage?.failures ?? 0} / {usage?.rateLimited ?? 0}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-ink-muted">Tokens</dt>
                      <dd className="font-semibold text-ink">
                        {usage?.totalTokens ?? 0}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-ink-muted">Retries</dt>
                      <dd className="font-semibold text-ink">
                        {usage?.retries ?? 0}
                      </dd>
                    </div>
                  </dl>
                </article>
              )
            })}
          </div>
        )}
      </section>

      {/* Simulator Controls */}
      <div id="simulator-controls" className="match-card p-6 space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-ink">Target match</span>
            <select
              value={matchId}
              onChange={(e) => setMatchId(e.target.value)}
              className="w-full rounded-lg border border-outline-variant bg-white px-3.5 py-2.5 text-sm text-ink"
            >
              {(
                matchesQuery.data?.matches ?? [
                  { id: 'demo', home: 'Coastal XI', away: 'Hill XI' },
                ]
              ).map((m) => (
                <option key={m.id} value={m.id}>
                  {m.id} — {m.home} vs {m.away}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-ink">
              Delivery outcome
            </span>
            <select
              value={outcome}
              onChange={(e) => setOutcome(e.target.value as MatchOutcome)}
              className="w-full rounded-lg border border-outline-variant bg-white px-3.5 py-2.5 text-sm text-ink"
            >
              {MATCH_OUTCOMES.map((o) => (
                <option key={o} value={o}>
                  {formatOutcomeLabel(o)}
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* Quick Trigger Pills */}
        <div className="space-y-2">
          <p className="text-xs font-semibold text-ink-muted">
            Quick trigger (commits immediately)
          </p>
          <div className="flex flex-wrap gap-2">
            {MATCH_OUTCOMES.map((o) => (
              <button
                key={o}
                type="button"
                disabled={busy}
                onClick={() => void commitDelivery(o)}
                className={`px-3.5 py-2 rounded-lg text-xs font-bold border transition-colors cursor-pointer disabled:opacity-60 ${
                  o === 'four' || o === 'six'
                    ? 'bg-secondary-container border-lime-accent text-on-secondary-fixed hover:bg-secondary-fixed-dim'
                    : o === 'wicket'
                      ? 'bg-wicket border-wicket text-white hover:bg-error'
                      : 'bg-white border-outline-variant text-ink hover:border-primary/40 hover:bg-surface-low'
                }`}
              >
                {formatOutcomeLabel(o)}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          disabled={busy}
          onClick={() => void commitDelivery(outcome)}
          className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-primary-container text-white text-sm font-bold hover:bg-primary disabled:opacity-60 cursor-pointer"
        >
          <Play className="w-4 h-4 fill-current" aria-hidden="true" />
          <span>{busy ? 'Committing delivery…' : 'Simulate Delivery'}</span>
        </button>

        {lastResult && (
          <div
            role="status"
            className="flex items-center gap-2 rounded-lg p-3 bg-primary-fixed/40 text-on-primary-fixed text-xs font-semibold"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{lastResult}</span>
          </div>
        )}

        {error && (
          <p
            role="alert"
            className="rounded-lg p-3 bg-error-container/75 text-on-error-container text-xs font-semibold"
          >
            {error}
          </p>
        )}
      </div>
    </div>
  )
}
