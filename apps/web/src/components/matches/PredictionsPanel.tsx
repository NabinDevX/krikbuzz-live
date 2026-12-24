import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { CheckCircle2, Lock, Zap } from 'lucide-react'
import { prediction as predictionContract } from '@krikbuzz/contracts'
import { api, type ApiError } from '../../lib/api/client'
import { session } from '../../lib/auth/session'
import { nextPredictionOver } from '../../lib/utils/format'
import type { MatchState } from '../../lib/api/models'

const BUCKETS = [
  { value: '0-5', label: '0–5 runs', hint: 'Tight / wickets' },
  { value: '6-10', label: '6–10 runs', hint: 'Steady scoring' },
  { value: '11+', label: '11+ runs', hint: 'Big over' },
] as const

export function PredictionsPanel({
  matchId,
  state,
  compact = false,
}: {
  matchId: string
  state?: MatchState
  compact?: boolean
}) {
  const { token, markExpired } = session()
  const over = state ? nextPredictionOver(state) : 1
  const innings = state?.innings ?? 1
  const closed =
    !state ||
    over > 20 ||
    state.wickets >= 10 ||
    (state.target !== null && state.runs >= state.target)
  const [locked, setLocked] = useState('')
  const windowKey = matchId + '-' + innings + '-' + over
  const [bucket, setBucket] = useState<'0-5' | '6-10' | '11+'>('6-10')
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState<{
    kind: 'success' | 'error'
    text: string
  } | null>(null)

  useEffect(() => {
    setFeedback(null)
  }, [windowKey])

  async function submitPrediction() {
    if (!token) {
      setFeedback({
        kind: 'error',
        text: 'Please sign in to lock a prediction for this over.',
      })
      return
    }
    setBusy(true)
    setFeedback(null)
    try {
      const payload = predictionContract.parse({ innings, over, bucket })
      await api(
        `matches/${encodeURIComponent(matchId)}/predictions`,
        payload,
        token,
      )
      setLocked(windowKey)
      setFeedback({
        kind: 'success',
        text: `Locked ${bucket} runs for Innings ${innings}, Over ${over}!`,
      })
    } catch (err) {
      const apiErr = err as ApiError
      if (apiErr.status === 401) markExpired()
      setFeedback({
        kind: 'error',
        text: apiErr.message || 'Could not record prediction.',
      })
    } finally {
      setBusy(false)
    }
  }

  if (closed)
    return (
      <div role="status" className="match-card p-5">
        {state
          ? 'Predictions reopen at the next innings.'
          : 'Waiting for the current over…'}
      </div>
    )
  return (
    <div className="match-card p-5 space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="font-display text-lg font-bold text-ink">
            Over {over} Prediction · Innings {innings}
          </h2>
          <p className="text-xs text-ink-muted">
            Predict total runs scored in the next upcoming over
          </p>
        </div>
        <Zap className="w-5 h-5 text-secondary shrink-0" aria-hidden="true" />
      </div>

      <div
        role="radiogroup"
        aria-label="Run range prediction bucket"
        className="grid grid-cols-3 gap-2"
      >
        {BUCKETS.map((option) => {
          const selected = bucket === option.value
          return (
            <button
              key={option.value}
              type="button"
              disabled={busy || locked === windowKey}
              role="radio"
              aria-checked={selected}
              onClick={() => setBucket(option.value)}
              className={`rounded-lg border px-2.5 py-2.5 text-center transition-all cursor-pointer ${
                selected
                  ? 'border-primary-container bg-primary-fixed/40 text-primary font-bold ring-1 ring-primary-container'
                  : 'border-outline-variant bg-white text-ink-muted hover:border-primary/40 hover:text-ink font-semibold'
              }`}
            >
              <span className="block text-xs sm:text-sm tabular-nums whitespace-nowrap">
                {option.value}
              </span>
              {!compact && (
                <span className="block text-[10px] font-normal mt-0.5 text-ink-muted">
                  {option.hint}
                </span>
              )}
            </button>
          )
        })}
      </div>

      <p className="text-center text-xs text-ink-muted tabular-nums">
        <strong className="text-primary">10 pts</strong> exact ·{' '}
        <strong className="text-ink">3 pts</strong> adjacent · 0 pts miss
      </p>

      {token ? (
        <button
          type="button"
          onClick={() => void submitPrediction()}
          disabled={busy || locked === windowKey}
          className="w-full py-3 px-4 rounded-lg bg-secondary-container text-on-secondary-fixed text-sm font-bold hover:bg-secondary-fixed-dim disabled:opacity-60 transition-all inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          <Lock className="w-4 h-4" aria-hidden="true" />
          <span>
            {busy
              ? 'Locking…'
              : locked === windowKey
                ? 'Prediction locked'
                : 'Lock Prediction'}
          </span>
        </button>
      ) : (
        <Link
          to="/login"
          className="w-full py-3 px-4 rounded-lg bg-primary-container text-white text-sm font-semibold hover:bg-primary transition-colors inline-flex items-center justify-center gap-2"
        >
          Sign in to Predict
        </Link>
      )}

      {feedback && (
        <div
          role="status"
          aria-live="polite"
          className={`flex items-start gap-2 rounded-lg p-3 text-xs font-medium ${
            feedback.kind === 'success'
              ? 'bg-primary-fixed/40 text-on-primary-fixed border border-primary/20'
              : 'bg-error-container/70 text-on-error-container border border-error/20'
          }`}
        >
          {feedback.kind === 'success' && (
            <CheckCircle2
              className="w-4 h-4 shrink-0 mt-0.5"
              aria-hidden="true"
            />
          )}
          <span>{feedback.text}</span>
        </div>
      )}
    </div>
  )
}
