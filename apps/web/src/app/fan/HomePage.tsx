import { useCallback, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowRight,
  BarChart3,
  Bot,
  ChevronRight,
  Sparkles,
} from 'lucide-react'
import { api } from '../../lib/api/client'
import { session } from '../../lib/auth/session'
import { useFeed } from '../../hooks/useFeed'
import { useWicketAlerts } from '../../hooks/useWicketAlerts'
import {
  calcProjectedScore,
  calcRunRate,
  formatInningsLabel,
  formatOvers,
  getMatchPhase,
  getTeamInitials,
} from '../../lib/utils/format'
import type { LeaderboardEntry, MatchSummary } from '../../lib/api/models'
import { BallChip } from '../../components/ui/BallChip'
import { ConnectionBadge } from '../../components/ui/ConnectionBadge'
import {
  EmptyState,
  ErrorState,
  MatchCardSkeleton,
  OfflineBanner,
} from '../../components/ui/StateViews'
import { queryClient } from '../Providers'

type FilterTab = 'all' | 'live' | 'upcoming' | 'completed'

export function HomePage() {
  const [filter, setFilter] = useState<FilterTab>('all')
  const token = session((s) => s.token)

  const matchesQuery = useQuery<{ matches: MatchSummary[] }>({
    queryKey: ['matches'],
    queryFn: () => api('matches', undefined, token),
    refetchInterval: 5000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: 'always',
  })

  const matches = matchesQuery.data?.matches ?? []
  const featured = matches.find((m) => m.id === 'demo') ?? matches[0]
  const featuredId = featured?.id ?? 'demo'

  const refresh = useCallback(
    (type?: string) => {
      if (type === 'match_transition')
        void queryClient.invalidateQueries({ queryKey: ['matches'] })
      if (type === 'leaderboard')
        void queryClient.invalidateQueries({
          queryKey: [featuredId, 'leaderboard'],
        })
    },
    [featuredId],
  )
  const alerts = useWicketAlerts(featuredId)
  const feed = useFeed(featuredId, refresh, {
    notifyWickets: alerts.mode === 'page',
  })

  const leaderboardQuery = useQuery<{ leaderboard: LeaderboardEntry[] }>({
    queryKey: [featuredId, 'leaderboard'],
    queryFn: () => api(`matches/${encodeURIComponent(featuredId)}/leaderboard`),
    refetchInterval: 10000,
  })

  const lastBall =
    featured && featured.seq >= feed.lastSeq ? undefined : feed.balls.at(-1)
  const featuredState = lastBall?.state ?? featured?.state
  const featuredRuns = lastBall?.score.runs ?? featuredState?.runs ?? 0
  const featuredWickets = lastBall?.score.wickets ?? featuredState?.wickets ?? 0
  const featuredOvers =
    lastBall?.score.overs ?? formatOvers(featuredState?.balls ?? 0)
  const featuredCrr = calcRunRate(featuredRuns, featuredState?.balls ?? 0)
  const projectedScore = featuredState
    ? calcProjectedScore(featuredState)
    : null
  const recentBalls = feed.balls.slice(-6)
  const recentRuns = recentBalls.reduce((sum, b) => sum + b.runs, 0)
  const recentWickets = recentBalls.filter((b) => b.isWicket).length

  const filteredMatches = useMemo(() => {
    return matches.filter((m) => {
      const state = m.id === featuredId && lastBall ? lastBall.state : m.state
      const isComplete =
        state.balls >= 120 ||
        state.wickets >= 10 ||
        (state.target !== null && state.runs >= state.target)
      const isUpcoming =
        !state.started && state.balls === 0 && state.runs === 0 && m.seq === 0
      if (filter === 'live') return !isComplete && !isUpcoming
      if (filter === 'upcoming') return isUpcoming
      if (filter === 'completed') return isComplete
      return true
    })
  }, [matches, filter, featuredId, lastBall])

  return (
    <div className="space-y-6 sm:space-y-8">
      {(feed.status === 'Offline' || feed.status === 'Reconnecting') && (
        <OfflineBanner
          lastSeq={feed.lastSeq}
          matchLabel={
            featured ? `${featured.home} vs ${featured.away}` : undefined
          }
          scoreLabel={
            featuredState
              ? `${featuredRuns}/${featuredWickets} (${featuredOvers} ov)`
              : undefined
          }
          onReconnect={feed.reconnect}
        />
      )}

      {/* Featured Live Match Hero Card */}
      <section aria-labelledby="featured-match-heading" className="on-dark">
        <div className="rounded-2xl bg-primary-container text-white overflow-hidden border border-primary-container shadow-sm">
          {/* Hero Top Strip */}
          <div className="px-4 sm:px-6 py-3 bg-primary/45 flex flex-wrap items-center justify-between gap-2 border-b border-white/10">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-secondary-container text-on-secondary-fixed text-[11px] font-bold tracking-wider uppercase">
                <span
                  className="w-1.5 h-1.5 rounded-full bg-primary animate-live-dot"
                  aria-hidden="true"
                />
                {featured?.simulated !== false
                  ? 'SIMULATED · T20 · LIVE'
                  : 'LIVE · T20'}
              </span>
              <span className="text-xs font-medium text-primary-fixed-dim">
                Match ID: {featured?.id ?? 'demo'}
              </span>
            </div>
            <div className="flex items-center gap-2 text-xs font-medium text-primary-fixed-dim">
              {featuredState && (
                <span>
                  {formatInningsLabel(featuredState.innings)} ·{' '}
                  {getMatchPhase(featuredState)}
                </span>
              )}
            </div>
          </div>

          {/* Hero Body */}
          <div className="p-5 sm:p-7 lg:p-8 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-center">
            <div className="lg:col-span-7 space-y-4">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-widest text-secondary-fixed-dim mb-1">
                  Featured Live Match
                </p>
                <h1
                  id="featured-match-heading"
                  className="font-display text-2xl sm:text-3xl lg:text-[34px] font-bold tracking-tight leading-tight"
                >
                  {featured ? (
                    <>
                      {featured.home}{' '}
                      <span className="text-primary-fixed-dim font-medium text-xl sm:text-2xl mx-1">
                        vs
                      </span>{' '}
                      {featured.away}
                    </>
                  ) : matchesQuery.isPending ? (
                    'Loading live match…'
                  ) : (
                    'Coastal XI vs Hill XI'
                  )}
                </h1>
              </div>

              <div className="flex flex-wrap items-baseline gap-x-5 gap-y-2">
                <div className="flex items-baseline gap-2.5">
                  <span className="font-display text-4xl sm:text-5xl font-bold tabular-nums tracking-tight leading-none">
                    {featuredState
                      ? `${featuredRuns}/${featuredWickets}`
                      : '—/—'}
                  </span>
                  <span className="text-sm sm:text-base font-medium text-primary-fixed tabular-nums">
                    {featuredOvers} overs
                  </span>
                </div>
                <span className="inline-flex items-center px-3 py-1 rounded-lg bg-white/10 border border-white/15 text-sm font-semibold text-secondary-container tabular-nums">
                  CRR {featuredCrr}
                </span>
                {featuredState?.target !== null &&
                  featuredState?.target !== undefined && (
                    <span className="inline-flex items-center px-3 py-1 rounded-lg bg-white/10 border border-white/15 text-xs font-semibold text-white tabular-nums">
                      Target {featuredState.target}
                    </span>
                  )}
              </div>

              <p className="text-sm text-primary-fixed-dim">
                {projectedScore !== null
                  ? `Projected 20-over score at current run rate: ${projectedScore}`
                  : 'Waiting for the next delivery from the live simulator.'}
                {featuredState && featuredState.partnership > 0 && (
                  <span className="ml-2 text-primary-fixed">
                    · Partnership {featuredState.partnership}
                  </span>
                )}
              </p>
            </div>

            <div className="lg:col-span-5 flex flex-col lg:items-end justify-between gap-4 sm:gap-5">
              <div className="w-full lg:w-auto bg-white/10 border border-white/15 rounded-xl p-4">
                <div className="flex items-center justify-between gap-4 mb-3">
                  <span className="text-[11px] font-bold tracking-wider uppercase text-primary-fixed-dim">
                    Recent {recentBalls.length || 6} Balls
                  </span>
                  <span className="text-[11px] font-bold tracking-wider uppercase text-secondary-fixed-dim tabular-nums">
                    {recentBalls.length
                      ? `${recentRuns} runs · ${recentWickets} wkt`
                      : 'Awaiting feed'}
                  </span>
                </div>
                <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
                  {recentBalls.length > 0 ? (
                    recentBalls.map((ball) => (
                      <BallChip
                        key={ball.seq}
                        outcome={ball.outcome}
                        darkSurface
                      />
                    ))
                  ) : (
                    <span className="text-xs text-primary-fixed-dim">
                      Live ball chips appear as deliveries stream in.
                    </span>
                  )}
                </div>
              </div>

              <Link
                to={`/matches/${encodeURIComponent(featuredId)}`}
                className="w-full lg:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-lg bg-secondary-container text-on-secondary-fixed text-sm font-bold hover:bg-secondary-fixed-dim active:scale-[0.99] transition-all shadow-sm"
              >
                <span>Open Live Match Centre</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Match Listing (8 cols) */}
        <section
          aria-labelledby="matches-heading"
          className="lg:col-span-8 space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2
                id="matches-heading"
                className="font-display text-2xl font-bold text-ink tracking-tight"
              >
                Match Centre
              </h2>
              <p className="text-xs text-ink-muted">
                Real-time scores, over predictions, and authoritative match
                history
              </p>
            </div>

            <div
              role="tablist"
              aria-label="Filter matches by status"
              className="inline-flex p-1 rounded-lg bg-surface-container border border-border-subtle overflow-x-auto no-scrollbar max-w-full"
            >
              {(
                [
                  ['all', 'All'],
                  ['live', 'Live'],
                  ['upcoming', 'Upcoming'],
                  ['completed', 'Completed'],
                ] as const
              ).map(([key, label]) => {
                const active = filter === key
                return (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setFilter(key)}
                    className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-white text-primary shadow-sm'
                        : 'text-ink-muted hover:text-primary'
                    }`}
                  >
                    {label}
                  </button>
                )
              })}
            </div>
          </div>

          {matchesQuery.isPending ? (
            <MatchCardSkeleton count={2} />
          ) : matchesQuery.isError ? (
            <ErrorState
              title="Match feed unavailable"
              description="Could not retrieve live matches from the server. Check connectivity and try again."
              onRetry={() => void matchesQuery.refetch()}
            />
          ) : filteredMatches.length === 0 ? (
            <EmptyState
              title={`No ${filter === 'all' ? '' : filter + ' '}matches right now`}
              description={
                filter === 'all'
                  ? 'No matches are currently seeded in the database.'
                  : 'Switch to All to see the active live simulated match.'
              }
              actionLabel={filter !== 'all' ? 'Show all matches' : undefined}
              onAction={filter !== 'all' ? () => setFilter('all') : undefined}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredMatches.map((m) => {
                const isFeaturedMatch = m.id === featuredId
                const isFeaturedLive = isFeaturedMatch && lastBall
                const state = isFeaturedLive ? lastBall.state : m.state
                const seq = isFeaturedLive ? lastBall.seq : m.seq
                const isComplete =
                  state.balls >= 120 ||
                  state.wickets >= 10 ||
                  (state.target !== null && state.runs >= state.target)
                const isUpcoming =
                  !state.started &&
                  state.balls === 0 &&
                  state.runs === 0 &&
                  seq === 0
                const battingHome = state.innings % 2 === 1

                return (
                  <article
                    key={m.id}
                    className={`match-card ${isFeaturedMatch ? '' : 'match-card-interactive'} p-5 flex flex-col justify-between gap-4`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold tracking-wider uppercase text-ink-muted">
                        {m.simulated ? 'SIMULATED · T20' : 'T20'} ·{' '}
                        {m.id.toUpperCase()}
                      </span>
                      {isComplete ? (
                        <span className="px-2.5 py-0.5 rounded-full bg-primary-fixed text-on-primary-fixed text-[11px] font-bold uppercase tracking-wider">
                          Completed
                        </span>
                      ) : isUpcoming ? (
                        <span className="px-2.5 py-0.5 rounded-full bg-surface-high text-ink-muted text-[11px] font-bold uppercase tracking-wider">
                          Starting
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-secondary-container text-on-secondary-fixed text-[11px] font-bold uppercase tracking-wider">
                          <span className="w-1.5 h-1.5 rounded-full bg-primary animate-live-dot" />
                          Live
                        </span>
                      )}
                    </div>

                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={`w-8 h-8 rounded-full text-[11px] font-bold flex items-center justify-center shrink-0 ${
                              battingHome
                                ? 'bg-primary-fixed text-on-primary-fixed'
                                : 'bg-surface-high text-ink-muted'
                            }`}
                          >
                            {getTeamInitials(m.home)}
                          </span>
                          <span
                            className={`text-base font-semibold truncate ${
                              battingHome ? 'text-ink' : 'text-ink-muted'
                            }`}
                          >
                            {m.home}
                          </span>
                        </div>
                        <div className="text-right shrink-0 tabular-nums">
                          {battingHome ? (
                            <>
                              <span className="text-base font-bold text-ink">
                                {state.runs}/{state.wickets}
                              </span>
                              <span className="text-xs text-ink-muted ml-1">
                                ({formatOvers(state.balls)})
                              </span>
                            </>
                          ) : (
                            <span className="text-xs text-ink-muted">
                              {state.innings > 1 ? 'Bowled' : 'Yet to bat'}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={`w-8 h-8 rounded-full text-[11px] font-bold flex items-center justify-center shrink-0 ${
                              !battingHome
                                ? 'bg-primary-fixed text-on-primary-fixed'
                                : 'bg-surface-high text-ink-muted'
                            }`}
                          >
                            {getTeamInitials(m.away)}
                          </span>
                          <span
                            className={`text-base font-semibold truncate ${
                              !battingHome ? 'text-ink' : 'text-ink-muted'
                            }`}
                          >
                            {m.away}
                          </span>
                        </div>
                        <div className="text-right shrink-0 tabular-nums">
                          {!battingHome ? (
                            <>
                              <span className="text-base font-bold text-ink">
                                {state.runs}/{state.wickets}
                              </span>
                              <span className="text-xs text-ink-muted ml-1">
                                ({formatOvers(state.balls)})
                              </span>
                            </>
                          ) : (
                            <span className="text-xs text-ink-muted">
                              Yet to bat
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-border-subtle flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-primary tabular-nums">
                        CRR {calcRunRate(state.runs, state.balls)} · Seq #{seq}
                      </span>
                      {isFeaturedMatch ? (
                        <span className="text-xs font-semibold text-ink-muted">
                          Featured match
                        </span>
                      ) : (
                        <Link
                          to={`/matches/${encodeURIComponent(m.id)}`}
                          className="inline-flex items-center gap-0.5 text-xs font-bold text-primary hover:underline"
                        >
                          {m.home} vs {m.away}
                          <span className="sr-only"> — Open scorecard</span>
                          <ChevronRight
                            className="w-4 h-4"
                            aria-hidden="true"
                          />
                        </Link>
                      )}
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </section>

        {/* Right Sidebar (4 cols) */}
        <aside
          aria-label="Live connection, top predictors, and AI assistant"
          className="lg:col-span-4 space-y-4"
        >
          <ConnectionBadge
            status={feed.status}
            latencyMs={feed.lastLatencyMs}
          />

          {/* Top Predictors Snapshot */}
          <div className="match-card p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BarChart3
                  className="w-5 h-5 text-primary"
                  aria-hidden="true"
                />
                <h3 className="font-display text-lg font-semibold text-ink">
                  Top Predictors
                </h3>
              </div>
              <Link
                to={`/matches/${encodeURIComponent(featuredId)}/leaderboard`}
                className="text-xs font-semibold text-primary hover:underline"
              >
                View All
              </Link>
            </div>

            {leaderboardQuery.isPending ? (
              <div className="space-y-2.5 animate-pulse">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-9 bg-surface-high rounded-lg" />
                ))}
              </div>
            ) : leaderboardQuery.isError ? (
              <p className="text-xs text-ink-muted">
                Leaderboard temporarily unavailable.
              </p>
            ) : leaderboardQuery.data.leaderboard.length === 0 ? (
              <div className="rounded-lg bg-surface-low p-4 text-center space-y-2">
                <p className="text-xs text-ink-muted">
                  No scored predictions yet. Predict the next over to claim #1.
                </p>
                <Link
                  to={`/matches/${encodeURIComponent(featuredId)}/predictions`}
                  className="inline-flex text-xs font-bold text-primary hover:underline"
                >
                  Make a prediction →
                </Link>
              </div>
            ) : (
              <div className="divide-y divide-border-subtle">
                {leaderboardQuery.data.leaderboard.slice(0, 4).map((entry) => (
                  <div
                    key={entry.rank}
                    className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-6 h-6 rounded-full text-[11px] font-bold flex items-center justify-center tabular-nums shrink-0 ${
                          entry.rank === 1
                            ? 'bg-secondary-container text-on-secondary-fixed'
                            : 'bg-surface-high text-ink'
                        }`}
                      >
                        {entry.rank}
                      </span>
                      <span className="text-sm font-semibold text-ink truncate">
                        {entry.name}
                      </span>
                    </div>
                    <div className="text-right shrink-0 tabular-nums">
                      <span className="block text-sm font-bold text-primary">
                        {entry.points.toLocaleString()} pts
                      </span>
                      <span className="block text-[11px] text-ink-muted">
                        {entry.accuracy}% acc
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Ask the Match AI Card */}
          <div className="match-card p-5 space-y-4">
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-lg bg-primary-fixed text-on-primary-fixed flex items-center justify-center shrink-0">
                <Bot className="w-5 h-5" aria-hidden="true" />
              </span>
              <div>
                <h3 className="font-display text-lg font-semibold text-ink leading-tight">
                  Ask the Match AI
                </h3>
                <p className="text-xs text-ink-muted">
                  Database-grounded stats &amp; recent overs
                </p>
              </div>
            </div>

            <p className="text-xs sm:text-sm text-ink-muted bg-surface-low rounded-lg p-3 border border-border-subtle">
              “What happened in the previous over and who is the top scorer
              right now?”
            </p>

            <Link
              to={`/matches/${encodeURIComponent(featuredId)}/ask`}
              className="w-full py-2.5 px-4 rounded-lg bg-primary-container text-white text-sm font-semibold hover:bg-primary transition-colors inline-flex items-center justify-center gap-2"
            >
              <Sparkles
                className="w-4 h-4 text-secondary-container"
                aria-hidden="true"
              />
              <span>Open Match AI Assistant</span>
            </Link>
          </div>
        </aside>
      </div>
    </div>
  )
}
