import { useWicketAlerts } from '../../hooks/useWicketAlerts'
import { useCallback, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, Bell, BellOff, Play, ShieldCheck } from 'lucide-react'
import { api, type ApiError } from '../../lib/api/client'
import { session } from '../../lib/auth/session'
import { useFeed } from '../../hooks/useFeed'
import {
  calcRunRate,
  formatInningsLabel,
  formatOutcomeLabel,
  formatOvers,
  getBattingTeamName,
  getMatchPhase,
} from '../../lib/utils/format'
import {
  MATCH_OUTCOMES,
  type AnnotationEvent,
  type ChatMessage,
  type LeaderboardEntry,
  type MatchOutcome,
  type MatchSummary,
} from '../../lib/api/models'
import { BallChip } from '../../components/ui/BallChip'
import { ConnectionBadge } from '../../components/ui/ConnectionBadge'
import {
  OfflineBanner,
  NotFoundPage,
  ErrorState,
} from '../../components/ui/StateViews'
import { ScorecardPanel } from '../../components/matches/ScorecardPanel'
import { CommentaryPanel } from '../../components/matches/CommentaryPanel'
import { PredictionsPanel } from '../../components/matches/PredictionsPanel'
import { LeaderboardPanel } from '../../components/matches/LeaderboardPanel'
import { FanChatPanel } from '../../components/matches/FanChatPanel'
import { AskMatchPanel } from '../../components/matches/AskMatchPanel'
import { queryClient } from '../Providers'

const TABS = [
  ['overview', 'Overview'],
  ['scorecard', 'Scorecard'],
  ['commentary', 'Commentary'],
  ['predictions', 'Predictions'],
  ['leaderboard', 'Leaderboard'],
  ['chat', 'Fan Chat'],
  ['ask', 'Ask the Match'],
] as const

export function MatchCentrePage() {
  const { id = 'demo', tab = 'overview' } = useParams()
  const base = `matches/${encodeURIComponent(id)}/`
  const { role, token } = session()

  const alerts = useWicketAlerts(id)
  const notifyWickets = alerts.mode !== 'off'
  const [simOutcome, setSimOutcome] = useState<MatchOutcome>('dot')
  const [simBusy, setSimBusy] = useState(false)
  const [simStatus, setSimStatus] = useState('')

  const refresh = useCallback(
    (type?: string) => {
      if (type === 'chat' || type === 'leaderboard')
        void queryClient.invalidateQueries({ queryKey: [id, type] })
      if (type === 'commentary' || type === 'innings_summary')
        void queryClient.invalidateQueries({ queryKey: [id, 'commentary'] })
      if (type === 'match_transition')
        void queryClient.invalidateQueries({ queryKey: ['matches'] })
    },
    [id],
  )

  const feed = useFeed(id, refresh, { notifyWickets: alerts.mode === 'page' })

  const matchesQuery = useQuery<{ matches: MatchSummary[] }>({
    queryKey: ['matches'],
    queryFn: () => api('matches'),
    refetchInterval: 10000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: 'always',
  })
  const matchInfo = matchesQuery.data?.matches.find((m) => m.id === id)
  const lastBall =
    matchInfo && matchInfo.seq > feed.lastSeq ? undefined : feed.balls.at(-1)
  const home = matchInfo?.home ?? 'Coastal XI'
  const away = matchInfo?.away ?? 'Hill XI'
  const currentState =
    lastBall &&
    matchInfo &&
    matchInfo.seq === lastBall.seq &&
    matchInfo.state.innings > lastBall.innings
      ? matchInfo.state
      : (lastBall?.state ?? matchInfo?.state)

  const { batting, bowling } = getBattingTeamName(
    home,
    away,
    currentState?.innings ?? 1,
  )

  const leaderboardQuery = useQuery<{ leaderboard: LeaderboardEntry[] }>({
    queryKey: [id, 'leaderboard'],
    queryFn: () => api(`${base}leaderboard`),
    refetchInterval: 10000,
    refetchIntervalInBackground: false,
  })

  const commentaryQuery = useQuery<{ annotations: AnnotationEvent[] }>({
    queryKey: [id, 'commentary'],
    queryFn: () => api(`${base}commentary`),
    refetchInterval: 5000,
    refetchIntervalInBackground: false,
  })

  const chatQuery = useQuery<{ messages: ChatMessage[] }>({
    queryKey: [id, 'chat'],
    queryFn: () => api(`${base}chat`),
    enabled: tab === 'chat',
    refetchInterval: 5000,
    refetchIntervalInBackground: false,
  })

  async function handleSimulate() {
    if (!token || role !== 'admin') return
    setSimBusy(true)
    setSimStatus('')
    try {
      const event = await api(`${base}simulate`, { outcome: simOutcome }, token)
      setSimStatus(
        `Committed delivery #${event.seq} (${formatOutcomeLabel(simOutcome)}).`,
      )
    } catch (err) {
      setSimStatus((err as ApiError).message || 'Simulation failed.')
    } finally {
      setSimBusy(false)
    }
  }

  const runs = currentState?.runs ?? 0
  const wickets = currentState?.wickets ?? 0
  const oversStr = formatOvers(currentState?.balls ?? 0)
  const crr = calcRunRate(runs, currentState?.balls ?? 0)
  const recentBalls = feed.balls.slice(-8)
  const fanOnlyTabs = ['predictions', 'leaderboard', 'chat']
  const visibleTabs =
    role === 'admin' ? TABS.filter(([key]) => !fanOnlyTabs.includes(key)) : TABS

  if (
    !TABS.some(([key]) => key === tab) ||
    (matchesQuery.isSuccess && !matchInfo)
  )
    return <NotFoundPage />
  if (matchesQuery.isError && !currentState)
    return (
      <ErrorState
        title="Could not load the match"
        onRetry={() => void matchesQuery.refetch()}
      />
    )
  if (role === 'admin' && fanOnlyTabs.includes(tab)) {
    return <Navigate to={`/matches/${encodeURIComponent(id)}`} replace />
  }

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Breadcrumb + Alerts Bar */}
      <div className="flex items-center justify-between gap-2 sm:gap-3">
        <Link
          to={role === 'admin' ? '/admin' : role === 'fan' ? '/fan/' : '/'}
          className="inline-flex size-9 shrink-0 items-center justify-center gap-1.5 rounded-full text-sm font-semibold text-primary hover:bg-surface-low sm:size-auto sm:hover:underline"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span className="max-sm:sr-only">All Matches</span>
        </Link>
        <h1 className="min-w-0 flex-1 truncate font-display text-base font-bold text-primary sm:hidden">
          {home} vs {away}
        </h1>
        {feed.status === 'Connected' && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-surface-low px-2.5 py-1 text-[11px] font-bold text-primary sm:hidden">
            <span
              className="size-2 rounded-full bg-lime-accent"
              aria-hidden="true"
            />
            LIVE
          </span>
        )}

        {typeof Notification !== 'undefined' && (
          <button
            type="button"
            disabled={alerts.busy || alerts.unavailable}
            aria-pressed={notifyWickets}
            onClick={() => void alerts.toggle()}
            className={`inline-flex shrink-0 items-center justify-center gap-1.5 max-sm:size-9 sm:px-3 sm:py-1.5 rounded-full border text-xs font-semibold transition-colors cursor-pointer ${
              notifyWickets
                ? 'bg-secondary-container border-lime-accent text-on-secondary-fixed'
                : 'bg-white border-outline-variant text-ink-muted hover:text-primary'
            }`}
          >
            {notifyWickets ? (
              <Bell className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <BellOff className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span className="max-sm:sr-only">
              {alerts.mode === 'page'
                ? 'Page alerts on'
                : notifyWickets
                  ? 'Wicket alerts on'
                  : 'Enable wicket alerts'}
            </span>
          </button>
        )}
      </div>

      {typeof Notification !== 'undefined' &&
        (alerts.message || alerts.mode === 'page') && (
          <p role="status" className="text-sm text-ink-muted">
            {alerts.message ||
              'Wicket alerts are on while the live score is open.'}
          </p>
        )}
      {(feed.status === 'Offline' ||
        feed.status === 'Reconnecting' ||
        feed.offlineSnapshot) && (
        <OfflineBanner
          lastSeq={feed.lastSeq}
          matchLabel={`${home} vs ${away}`}
          scoreLabel={
            currentState ? `${runs}/${wickets} (${oversStr} ov)` : undefined
          }
          onReconnect={feed.reconnect}
        />
      )}

      {/* Hero Scoreboard Banner */}
      <section aria-label="Live Match Scoreboard" className="on-dark">
        <div className="rounded-2xl bg-primary-container text-white overflow-hidden border border-primary-container shadow-sm">
          {/* Top Metadata Strip */}
          <div className="px-4 sm:px-6 py-3 bg-primary/45 border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider ${
                  feed.status === 'Connected'
                    ? 'bg-secondary-container text-on-secondary-fixed'
                    : feed.status === 'Reconnecting' ||
                        feed.status === 'Connecting'
                      ? 'bg-amber-200 text-amber-950'
                      : 'bg-error-container text-on-error-container'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    feed.status === 'Connected'
                      ? 'bg-primary animate-live-dot'
                      : feed.status === 'Offline'
                        ? 'bg-error'
                        : 'bg-amber-700 animate-live-dot'
                  }`}
                />
                SIMULATED · {feed.status}
              </span>
              <span className="hidden sm:inline text-xs text-primary-fixed-dim">
                Match ID: {id}
                {feed.lastSeq > 0 ? ` · Seq #${feed.lastSeq}` : ''}
              </span>
            </div>
            <ConnectionBadge
              status={feed.status}
              latencyMs={feed.lastLatencyMs}
              variant="dark"
            />
          </div>

          {/* Scoreboard Main Content */}
          <div className="p-4 sm:p-7 flex flex-col lg:flex-row lg:items-end justify-between gap-4 sm:gap-6">
            <div className="space-y-3 min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wider text-secondary-fixed-dim">
                <span className="sm:hidden">{batting} · </span>
                {formatInningsLabel(currentState?.innings ?? 1)}
                {currentState ? ` · ${getMatchPhase(currentState)}` : ''}
              </p>
              <h1 className="hidden sm:block font-display text-3xl font-bold tracking-tight leading-tight">
                {home}{' '}
                <span className="text-primary-fixed-dim font-medium text-lg sm:text-xl mx-1">
                  vs
                </span>{' '}
                {away}
              </h1>

              <div
                role="status"
                aria-atomic="true"
                className="flex flex-wrap items-baseline gap-x-4 gap-y-2"
              >
                <span className="font-display text-4xl sm:text-5xl font-bold tabular-nums leading-none">
                  {currentState ? `${runs}/${wickets}` : '—'}
                </span>
                <span className="text-base sm:text-lg font-medium text-primary-fixed tabular-nums">
                  {oversStr} overs
                </span>
                <span className="inline-flex px-2.5 py-1 rounded-lg bg-white/10 border border-white/15 text-xs sm:text-sm font-semibold text-secondary-container tabular-nums">
                  CRR {crr}
                </span>
              </div>

              {currentState && (
                <p className="text-xs sm:text-sm text-primary-fixed-dim tabular-nums">
                  Partnership:{' '}
                  <strong className="text-white">
                    {currentState.partnership} runs
                  </strong>
                  {' · '}Extras:{' '}
                  <strong className="text-white">{currentState.extras}</strong>
                  {currentState.target !== null && (
                    <>
                      {' · '}Target:{' '}
                      <strong className="text-secondary-container">
                        {currentState.target}
                      </strong>
                    </>
                  )}
                </p>
              )}
            </div>

            <div className="lg:text-right space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-primary-fixed-dim">
                Recent Deliveries
              </p>
              <div className="flex items-center lg:justify-end gap-2 overflow-x-auto no-scrollbar pb-0.5">
                {recentBalls.length > 0 ? (
                  recentBalls.map((b, index) => (
                    <span
                      key={b.seq}
                      className={
                        index < recentBalls.length - 6
                          ? 'hidden sm:inline-flex'
                          : 'inline-flex'
                      }
                    >
                      <BallChip outcome={b.outcome} darkSurface />
                    </span>
                  ))
                ) : (
                  <span className="text-xs text-primary-fixed-dim">
                    Waiting for live deliveries…
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Horizontal Section Tab Bar — pills on mobile, underline tabs on desktop */}
          <nav
            aria-label="Match sections"
            className="bg-white text-ink border-t border-border-subtle px-3 py-2.5 md:py-0 sm:px-6 flex items-center gap-2 md:gap-2 overflow-x-auto no-scrollbar"
          >
            {visibleTabs.map(([key, label]) => {
              const active = tab === key
              return (
                <Link
                  key={key}
                  to={`/matches/${encodeURIComponent(id)}${key === 'overview' ? '' : '/' + key}`}
                  aria-current={active ? 'page' : undefined}
                  className={`whitespace-nowrap transition-colors shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold md:rounded-none md:px-4 md:py-3.5 md:text-sm md:border-b-2 ${
                    active
                      ? 'bg-primary-container text-white md:bg-transparent md:border-primary-container md:text-primary'
                      : 'bg-surface-low text-ink-muted hover:text-primary md:bg-transparent md:border-transparent'
                  }`}
                >
                  {label}
                </Link>
              )
            })}
          </nav>
        </div>
      </section>

      {/* Main Content Area by Tab */}
      {tab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-start">
          <div
            className={`min-w-0 space-y-4 sm:space-y-6 ${
              role === 'admin' ? 'lg:col-span-12' : 'lg:col-span-8'
            }`}
          >
            {role !== 'admin' && (
              <div className="lg:hidden">
                <PredictionsPanel matchId={id} state={currentState} compact />
              </div>
            )}
            {currentState && (
              <ScorecardPanel
                state={currentState}
                battingTeam={batting}
                bowlingTeam={bowling}
                compact
              />
            )}
            <CommentaryPanel
              annotations={commentaryQuery.data?.annotations ?? []}
              balls={feed.balls}
              isPending={commentaryQuery.isPending}
              isError={commentaryQuery.isError}
              onRetry={() => void commentaryQuery.refetch()}
              limit={8}
              showSummary
            />
          </div>

          {role !== 'admin' && (
            <aside className="lg:col-span-4 space-y-6">
              <div className="hidden lg:block">
                <PredictionsPanel matchId={id} state={currentState} compact />
              </div>
              <LeaderboardPanel
                matchId={id}
                entries={leaderboardQuery.data?.leaderboard ?? []}
                isPending={leaderboardQuery.isPending}
                isError={leaderboardQuery.isError}
                onRetry={() => void leaderboardQuery.refetch()}
                compact
              />
              <AskMatchPanel matchId={id} compact />
            </aside>
          )}
        </div>
      )}

      {tab === 'scorecard' &&
        (currentState ? (
          <ScorecardPanel
            state={currentState}
            battingTeam={batting}
            bowlingTeam={bowling}
          />
        ) : (
          <div className="match-card p-8 text-center text-sm text-ink-muted">
            Waiting for authoritative match state snapshot…
          </div>
        ))}

      {tab === 'commentary' && (
        <CommentaryPanel
          annotations={commentaryQuery.data?.annotations ?? []}
          balls={feed.balls}
          isPending={commentaryQuery.isPending}
          isError={commentaryQuery.isError}
          onRetry={() => void commentaryQuery.refetch()}
          showSummary
        />
      )}

      {tab === 'predictions' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7">
            <PredictionsPanel matchId={id} state={currentState} />
          </div>
          <div className="lg:col-span-5">
            <LeaderboardPanel
              matchId={id}
              entries={leaderboardQuery.data?.leaderboard ?? []}
              isPending={leaderboardQuery.isPending}
              isError={leaderboardQuery.isError}
              onRetry={() => void leaderboardQuery.refetch()}
              compact
            />
          </div>
        </div>
      )}

      {tab === 'leaderboard' && (
        <LeaderboardPanel
          matchId={id}
          entries={leaderboardQuery.data?.leaderboard ?? []}
          isPending={leaderboardQuery.isPending}
          isError={leaderboardQuery.isError}
          onRetry={() => void leaderboardQuery.refetch()}
        />
      )}

      {tab === 'chat' && (
        <div className="max-w-3xl">
          <FanChatPanel
            matchId={id}
            messages={chatQuery.data?.messages ?? []}
            isPending={chatQuery.isPending}
            isError={chatQuery.isError}
            onRetry={() => void chatQuery.refetch()}
            onSent={() => void chatQuery.refetch()}
          />
        </div>
      )}

      {tab === 'ask' && (
        <div className="max-w-3xl">
          <AskMatchPanel matchId={id} />
        </div>
      )}

      {/* Admin Quick Simulator Strip */}
      {role === 'admin' && (
        <section
          aria-label="Administrator Delivery Simulator"
          className="match-card p-5 border-primary-container/25 bg-primary-fixed/15"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-lg bg-primary-container text-secondary-container flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5" aria-hidden="true" />
              </span>
              <div>
                <h2 className="font-display text-base font-bold text-primary">
                  Admin Simulator Control
                </h2>
                <p className="text-xs text-ink-muted">
                  Commit a deterministic delivery to match <code>{id}</code>
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor="inline-sim-outcome" className="sr-only">
                Delivery outcome
              </label>
              <select
                id="inline-sim-outcome"
                value={simOutcome}
                onChange={(e) => setSimOutcome(e.target.value as MatchOutcome)}
                className="rounded-lg border border-outline-variant bg-white px-3 py-2 text-sm text-ink"
              >
                {MATCH_OUTCOMES.map((outcome) => (
                  <option key={outcome} value={outcome}>
                    {formatOutcomeLabel(outcome)}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={simBusy}
                onClick={() => void handleSimulate()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary-container text-white text-sm font-semibold hover:bg-primary disabled:opacity-60 cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                <span>{simBusy ? 'Committing…' : 'Simulate Delivery'}</span>
              </button>
            </div>
          </div>
          {simStatus && (
            <p
              className="mt-2.5 text-xs font-semibold text-primary"
              role="status"
            >
              {simStatus}
            </p>
          )}
        </section>
      )}
    </div>
  )
}
