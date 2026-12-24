import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Bell, KeyRound, LogOut, ShieldCheck, Target, User } from 'lucide-react'
import { useWicketAlerts } from '../../hooks/useWicketAlerts'
import { api } from '../../lib/api/client'
import { session } from '../../lib/auth/session'
import type { PredictionRecord, UserProfile } from '../../lib/api/models'
import {
  EmptyState,
  ErrorState,
  PanelSkeleton,
} from '../../components/ui/StateViews'

function VerifyEmail({
  token,
  onVerified,
}: {
  token: string
  onVerified: () => void
}) {
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const otp = new FormData(event.currentTarget).get('otp')
    setBusy(true)
    try {
      if (sent) {
        await api('auth/signup/verify', { email, otp }, token)
        onVerified()
      } else {
        await api('auth/signup/resend', { email }, token)
        setSent(true)
        setMessage(
          'Check your inbox for a six-digit code. It expires in five minutes.',
        )
      }
    } catch (error) {
      setMessage((error as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <form className="match-card p-5 space-y-3" onSubmit={submit}>
      <h2 className="font-bold">Verify your email (optional)</h2>
      <label className="block">
        {sent ? 'Verification code' : 'Account email'}
        {sent ? (
          <input
            className="ml-2 border rounded p-2"
            key="otp"
            required
            name="otp"
            inputMode="numeric"
            pattern="[0-9]{6}"
          />
        ) : (
          <input
            className="ml-2 border rounded p-2"
            required
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        )}
      </label>
      <button disabled={busy} className="font-semibold text-primary underline">
        {sent ? 'Verify code' : 'Send code'}
      </button>
      {sent && (
        <button
          type="button"
          disabled={busy}
          className="ml-4"
          onClick={() => {
            setSent(false)
            setMessage('')
          }}
        >
          Start over
        </button>
      )}
      <p role="status">{message}</p>
    </form>
  )
}

function NotificationSettings() {
  const alerts = useWicketAlerts('demo')
  const enabled = alerts.mode !== 'off'
  const status =
    alerts.mode === 'push'
      ? 'Background alerts are on, even when the match tab is closed.'
      : alerts.mode === 'page'
        ? 'Alerts are on while the live score is open on Home or in the match centre.'
        : 'Turn on alerts to get the score when a wicket falls.'

  return (
    <section
      className="match-card p-5 sm:p-6"
      aria-labelledby="notification-settings"
    >
      <h2
        id="notification-settings"
        className="flex items-center gap-2 font-display text-lg font-bold text-ink"
      >
        <Bell className="size-5 text-primary" aria-hidden="true" />
        Notifications
      </h2>
      <div className="mt-4 flex items-center justify-between gap-4">
        <div>
          <h3 id="wicket-label" className="text-sm font-semibold text-ink">
            Wicket alerts
          </h3>
          <p className="mt-1 text-sm text-ink-muted">
            <Link
              to="/matches/demo"
              className="font-medium text-primary underline underline-offset-2"
            >
              Live demo
            </Link>
            {' · '}This browser only
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-labelledby="wicket-label"
          aria-describedby="wicket-status"
          aria-checked={enabled}
          aria-busy={alerts.busy}
          disabled={alerts.busy || alerts.unavailable}
          onClick={() => void alerts.toggle()}
          className="inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-2 rounded-lg px-1 text-sm font-semibold text-primary disabled:cursor-not-allowed disabled:opacity-60"
        >
          {enabled ? 'On' : 'Off'}
          <span
            className={`flex h-7 w-12 items-center rounded-full p-1 ${enabled ? 'bg-primary-container' : 'bg-ink-muted'}`}
          >
            <span
              className={`size-5 rounded-full bg-white shadow-sm transition-transform motion-reduce:transition-none ${enabled ? 'translate-x-5' : ''}`}
            />
          </span>
        </button>
      </div>
      <p
        id="wicket-status"
        role="status"
        className="mt-3 text-sm text-ink-muted"
      >
        {alerts.busy
          ? 'Updating notification settings…'
          : alerts.message || status}
      </p>
    </section>
  )
}

export function ProfilePage() {
  const { token, name, role, signOut } = session()

  const meQuery = useQuery<{
    hasPassword?: boolean
    emailVerified?: boolean
    user: UserProfile
    predictions: PredictionRecord[]
  }>({
    queryKey: ['me', token],
    queryFn: () => api('me', undefined, token),
    enabled: Boolean(token),
  })

  if (!token) {
    return (
      <div className="max-w-lg mx-auto my-8">
        <EmptyState
          title="Sign in to view your account"
          description="Track your over predictions, points earned, accuracy rate, and account settings."
          actionLabel="Sign In"
          actionTo="/login"
        />
      </div>
    )
  }

  const predictions = meQuery.data?.predictions ?? []
  const totalPoints = predictions.reduce((sum, p) => sum + (p.points ?? 0), 0)
  const scoredCount = predictions.filter((p) => p.status === 'scored').length
  const exactCount = predictions.filter((p) => p.points === 10).length
  const accuracy = scoredCount
    ? Math.round((exactCount / scoredCount) * 100)
    : 0

  return (
    <div className="space-y-6">
      {/* Account Hero */}
      <section className="match-card p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <span className="w-14 h-14 rounded-2xl bg-primary-container text-secondary-container flex items-center justify-center shrink-0">
            <User className="w-7 h-7" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-2xl font-bold text-ink truncate">
                {meQuery.data?.user.name || name}
              </h1>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-secondary-container text-on-secondary-fixed">
                {meQuery.data?.user.role || role || 'fan'}
              </span>
            </div>
            <p className="text-xs text-ink-muted mt-0.5">
              {role === 'admin'
                ? 'Administrator profile and account preferences'
                : 'Authoritative prediction history and account preferences'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            to={
              meQuery.data?.hasPassword === false
                ? '/set-password'
                : '/change-password'
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-outline-variant bg-white text-xs font-semibold text-primary hover:bg-surface-low"
          >
            <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
            Password
          </Link>
          {role === 'admin' && (
            <Link
              to="/admin"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-primary-fixed text-on-primary-fixed text-xs font-semibold hover:bg-primary-fixed-dim"
            >
              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
              Admin Console
            </Link>
          )}
          <button
            type="button"
            onClick={signOut}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-error/30 text-xs font-semibold text-error hover:bg-error-container/30 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            Sign Out
          </button>
        </div>
      </section>

      {role === 'admin' ? (
        <section className="match-card flex flex-col gap-3 p-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-lg font-bold text-ink">
              Administrator account
            </h2>
            <p className="mt-1 text-sm text-ink-muted">
              Your administrator access is governed by the project owner
              approval process.
            </p>
          </div>
          <Link
            to="/admin"
            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-primary-container px-4 py-2.5 text-xs font-semibold text-white hover:bg-primary"
          >
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            Admin Console
          </Link>
        </section>
      ) : (
        <>
          <NotificationSettings />
          {meQuery.data?.emailVerified === false && (
            <VerifyEmail
              token={token}
              onVerified={() => void meQuery.refetch()}
            />
          )}
          {/* Summary Stats */}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <div className="match-card p-5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                Total Points
              </p>
              <p className="mt-1 font-display text-3xl font-bold tabular-nums text-primary">
                {totalPoints}
              </p>
            </div>
            <div className="match-card p-5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                Predictions
              </p>
              <p className="mt-1 font-display text-3xl font-bold tabular-nums text-ink">
                {predictions.length}
              </p>
            </div>
            <div className="match-card p-5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                Exact Hits
              </p>
              <p className="mt-1 font-display text-3xl font-bold tabular-nums text-secondary">
                {exactCount}
              </p>
            </div>
            <div className="match-card p-5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                Accuracy
              </p>
              <p className="mt-1 font-display text-3xl font-bold tabular-nums text-ink">
                {accuracy}%
              </p>
            </div>
          </div>
        </>
      )}

      {role === 'fan' && (
        <section className="match-card overflow-hidden">
          <div className="px-5 py-4 border-b border-border-subtle flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Target className="w-5 h-5 text-primary" aria-hidden="true" />
              <h2 className="font-display text-lg font-semibold text-ink">
                My Predictions
              </h2>
            </div>
            <Link
              to="/matches/demo/predictions"
              className="text-xs font-semibold text-primary hover:underline"
            >
              Predict next over →
            </Link>
          </div>

          {meQuery.isPending ? (
            <div className="p-5">
              <PanelSkeleton rows={4} />
            </div>
          ) : meQuery.isError ? (
            <div className="p-5">
              <ErrorState
                title="Could not load predictions"
                description="Please try again."
                onRetry={() => void meQuery.refetch()}
              />
            </div>
          ) : predictions.length === 0 ? (
            <div className="p-5">
              <EmptyState
                title="No predictions yet"
                description="Pick a run range for the next over in any live match to start earning points."
                actionLabel="Open Live Demo Match"
                actionTo="/matches/demo/predictions"
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm border-collapse tabular-nums">
                <thead>
                  <tr className="bg-surface-low text-[11px] uppercase tracking-wider text-ink-muted border-b border-border-subtle">
                    <th className="py-3 px-5 text-left font-bold">Match</th>
                    <th className="py-3 px-3 text-right font-bold">Innings</th>
                    <th className="py-3 px-3 text-right font-bold">Over</th>
                    <th className="py-3 px-3 text-center font-bold">Bucket</th>
                    <th className="py-3 px-3 text-center font-bold">Status</th>
                    <th className="py-3 px-5 text-right font-bold">Points</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {predictions.map((p) => (
                    <tr
                      key={`${p.match_id}-${p.innings}-${p.over_no}`}
                      className="bg-white"
                    >
                      <td className="py-3 px-5 font-semibold text-primary">
                        <Link
                          to={`/matches/${encodeURIComponent(p.match_id)}`}
                          className="hover:underline"
                        >
                          {p.match_id}
                        </Link>
                      </td>
                      <td className="py-3 px-3 text-right text-ink-muted">
                        {p.innings}
                      </td>
                      <td className="py-3 px-3 text-right text-ink-muted">
                        {p.over_no}
                      </td>
                      <td className="py-3 px-3 text-center font-semibold text-ink">
                        {p.bucket}
                      </td>
                      <td className="py-3 px-3 text-center">
                        <span
                          className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase ${
                            p.status === 'scored'
                              ? 'bg-primary-fixed text-on-primary-fixed'
                              : p.status === 'void'
                                ? 'bg-surface-high text-ink-muted'
                                : 'bg-secondary-container text-on-secondary-fixed'
                          }`}
                        >
                          {p.status}
                        </span>
                      </td>
                      <td className="py-3 px-5 text-right font-bold text-primary">
                        {p.points ?? '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  )
}
