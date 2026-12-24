import { Link } from 'react-router-dom'
import { BarChart3 } from 'lucide-react'
import type { LeaderboardEntry } from '../../lib/api/models'
import { EmptyState, ErrorState, PanelSkeleton } from '../ui/StateViews'

export function LeaderboardPanel({
  matchId,
  entries,
  isPending,
  isError,
  onRetry,
  compact = false,
}: {
  matchId: string
  entries: LeaderboardEntry[]
  isPending: boolean
  isError: boolean
  onRetry?: () => void
  compact?: boolean
}) {
  const rows = compact ? entries.slice(0, 4) : entries

  return (
    <div className="match-card overflow-hidden">
      <div className="px-5 py-4 border-b border-border-subtle flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <BarChart3 className="w-5 h-5 text-primary" aria-hidden="true" />
          <h2 className="font-display text-lg font-semibold text-ink">
            {compact ? 'Live Leaderboard' : 'Match Leaderboard'}
          </h2>
        </div>
        {compact && (
          <Link
            to={`/matches/${encodeURIComponent(matchId)}/leaderboard`}
            className="text-xs font-semibold text-primary hover:underline"
          >
            View Full Leaderboard
          </Link>
        )}
      </div>

      <div className={compact ? 'p-5' : ''}>
        {isPending ? (
          <div className={compact ? '' : 'p-5'}>
            <PanelSkeleton rows={compact ? 4 : 6} />
          </div>
        ) : isError ? (
          <div className={compact ? '' : 'p-5'}>
            <ErrorState
              title="Leaderboard unavailable"
              description="Could not load rankings right now."
              onRetry={onRetry}
            />
          </div>
        ) : rows.length === 0 ? (
          <div className={compact ? '' : 'p-5'}>
            <EmptyState
              title="No scored predictions yet"
              description="Predictions are scored automatically at the end of each over."
              actionLabel={compact ? undefined : 'Make a Prediction'}
              actionTo={
                compact
                  ? undefined
                  : `/matches/${encodeURIComponent(matchId)}/predictions`
              }
            />
          </div>
        ) : compact ? (
          <div className="divide-y divide-border-subtle">
            {rows.map((r) => (
              <div
                key={r.rank}
                className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`w-6 h-6 rounded-full text-[11px] font-bold flex items-center justify-center tabular-nums shrink-0 ${
                      r.rank === 1
                        ? 'bg-secondary-container text-on-secondary-fixed'
                        : 'bg-surface-high text-ink'
                    }`}
                  >
                    {r.rank}
                  </span>
                  <span className="text-sm font-semibold text-ink truncate">
                    {r.name}
                  </span>
                </div>
                <div className="text-right tabular-nums shrink-0">
                  <span className="block text-sm font-bold text-primary">
                    {r.points} pts
                  </span>
                  <span className="block text-[11px] text-ink-muted">
                    {r.accuracy}% acc
                  </span>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse tabular-nums">
              <thead>
                <tr className="bg-surface-low text-[11px] uppercase tracking-wider text-ink-muted border-b border-border-subtle">
                  <th className="py-3 px-5 text-left font-bold">Rank</th>
                  <th className="py-3 px-3 text-left font-bold">Fan</th>
                  <th className="py-3 px-3 text-right font-bold">Points</th>
                  <th className="py-3 px-3 text-right font-bold">
                    Correct / Total
                  </th>
                  <th className="py-3 px-5 text-right font-bold">Accuracy</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {rows.map((r) => (
                  <tr
                    key={r.rank}
                    className={
                      r.rank === 1 ? 'bg-primary-fixed/15' : 'bg-white'
                    }
                  >
                    <td className="py-3.5 px-5">
                      <span
                        className={`w-7 h-7 rounded-full text-xs font-bold inline-flex items-center justify-center ${
                          r.rank === 1
                            ? 'bg-secondary-container text-on-secondary-fixed'
                            : 'bg-surface-high text-ink'
                        }`}
                      >
                        {r.rank}
                      </span>
                    </td>
                    <td className="py-3.5 px-3 font-semibold text-ink">
                      {r.name}
                    </td>
                    <td className="py-3.5 px-3 text-right font-bold text-primary">
                      {r.points}
                    </td>
                    <td className="py-3.5 px-3 text-right text-ink-muted">
                      {r.correct}/{r.total}
                    </td>
                    <td className="py-3.5 px-5 text-right font-semibold text-ink">
                      {r.accuracy}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
