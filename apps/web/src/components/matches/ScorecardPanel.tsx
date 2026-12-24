import {
  calcEconomy,
  calcStrikeRate,
  formatOvers,
} from '../../lib/utils/format'
import type { MatchState } from '../../lib/api/models'

export function ScorecardPanel({
  state,
  battingTeam,
  bowlingTeam,
  compact = false,
}: {
  state: MatchState
  battingTeam: string
  bowlingTeam: string
  compact?: boolean
}) {
  const battersToShow = compact
    ? [state.striker, state.partner]
        .filter(
          (idx, i, arr) =>
            idx >= 0 && idx < state.batters.length && arr.indexOf(idx) === i,
        )
        .map((idx) => ({ idx, stats: state.batters[idx]! }))
    : state.batters.map((stats, idx) => ({ idx, stats }))

  const activeBowlerIdx =
    Math.floor(state.balls / 6) % Math.max(1, state.bowlers.length)
  const bowlersToShow = compact
    ? [
        {
          idx: activeBowlerIdx,
          stats: state.bowlers[activeBowlerIdx] ?? {
            runs: 0,
            balls: 0,
            wickets: 0,
          },
        },
      ]
    : state.bowlers.map((stats, idx) => ({ idx, stats }))

  return (
    <div className="match-card overflow-hidden max-sm:[&_table]:text-xs max-sm:[&_th]:px-1.5 max-sm:[&_td]:px-1.5 max-sm:[&_tr>:first-child]:pl-3 max-sm:[&_tr>:last-child]:pr-3">
      <div className="px-3 py-3 sm:px-5 sm:py-4 border-b border-border-subtle flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-lg font-semibold text-ink">
          {compact ? 'Active Crease' : 'Detailed Scorecard'}
        </h2>
        <span className="text-xs font-semibold text-primary">
          {battingTeam} Batting · Extras {state.extras}
        </span>
      </div>

      {/* Batting Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-sm border-collapse tabular-nums">
          <thead>
            <tr className="bg-surface-low text-[11px] uppercase tracking-wider text-ink-muted border-b border-border-subtle">
              <th className="py-2.5 px-5 text-left font-bold">Batter</th>
              <th className="py-2.5 px-3 text-right font-bold">R</th>
              <th className="py-2.5 px-3 text-right font-bold">B</th>
              <th className="py-2.5 px-3 text-right font-bold">4s</th>
              <th className="py-2.5 px-3 text-right font-bold">6s</th>
              <th className="py-2.5 px-5 text-right font-bold">SR</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border-subtle">
            {battersToShow.map(({ idx, stats }) => {
              const isStriker = idx === state.striker
              const isPartner = idx === state.partner
              const hasBatted =
                stats.balls > 0 || stats.runs > 0 || isStriker || isPartner
              const fours =
                stats.fours ?? (stats.boundaries === 0 ? 0 : undefined)
              const sixes =
                stats.sixes ?? (stats.boundaries === 0 ? 0 : undefined)
              return (
                <tr
                  key={idx}
                  className={isStriker ? 'bg-primary-fixed/15' : 'bg-white'}
                >
                  <td className="py-3 px-5 font-medium text-ink whitespace-nowrap">
                    <span className="inline-flex flex-wrap items-center gap-1 sm:gap-2">
                      <span>
                        <span className="max-sm:sr-only">{battingTeam} </span>
                        Player {idx + 1}
                      </span>
                      {isStriker && (
                        <span
                          className="w-2 h-2 rounded-full bg-lime-accent"
                          title="On strike"
                          aria-label="On strike"
                        />
                      )}
                      {!isStriker && isPartner && (
                        <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-surface-high text-ink-muted">
                          Not out
                        </span>
                      )}
                      {!hasBatted && !compact && (
                        <span className="text-[11px] text-outline font-normal">
                          Yet to bat
                        </span>
                      )}
                    </span>
                  </td>
                  <td className="py-3 px-3 text-right font-bold text-ink">
                    {stats.runs}
                  </td>
                  <td className="py-3 px-3 text-right text-ink-muted">
                    {stats.balls}
                  </td>
                  <td
                    className="py-3 px-3 text-right text-ink-muted"
                    title={
                      fours === undefined
                        ? `Legacy snapshot: ${stats.boundaries} total boundaries`
                        : undefined
                    }
                  >
                    {fours ?? '—'}
                  </td>
                  <td
                    className="py-3 px-3 text-right text-ink-muted"
                    title={
                      sixes === undefined
                        ? `Legacy snapshot: ${stats.boundaries} total boundaries`
                        : undefined
                    }
                  >
                    {sixes ?? '—'}
                  </td>
                  <td className="py-3 px-5 text-right text-ink-muted">
                    {calcStrikeRate(stats.runs, stats.balls)}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {/* Bowling Table */}
      <div className="overflow-x-auto border-t border-border-subtle">
        <table className="w-full text-sm border-collapse tabular-nums">
          <thead>
            <tr className="bg-surface-low text-[11px] uppercase tracking-wider text-ink-muted border-b border-border-subtle">
              <th className="py-2.5 px-5 text-left font-bold">
                Bowler ({bowlingTeam})
              </th>
              <th className="py-2.5 px-3 text-right font-bold">O</th>
              <th className="py-2.5 px-3 text-right font-bold">R</th>
              <th className="py-2.5 px-3 text-right font-bold">W</th>
              <th className="py-2.5 px-5 text-right font-bold">ECO</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border-subtle">
            {bowlersToShow.map(({ idx, stats }) => {
              const isBowling = idx === activeBowlerIdx
              return (
                <tr
                  key={idx}
                  className={isBowling ? 'bg-primary-fixed/10' : 'bg-white'}
                >
                  <td className="py-3 px-5 font-medium text-ink whitespace-nowrap">
                    <span className="inline-flex flex-wrap items-center gap-1 sm:gap-2">
                      <span>
                        <span className="max-sm:sr-only">{bowlingTeam} </span>
                        Bowler {idx + 1}
                      </span>
                      {isBowling && (
                        <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-primary-fixed text-on-primary-fixed">
                          Bowling
                        </span>
                      )}
                    </span>
                  </td>
                  <td className="py-3 px-3 text-right text-ink-muted">
                    {formatOvers(stats.balls)}
                  </td>
                  <td className="py-3 px-3 text-right text-ink-muted">
                    {stats.runs}
                  </td>
                  <td className="py-3 px-3 text-right font-bold text-ink">
                    {stats.wickets}
                  </td>
                  <td className="py-3 px-5 text-right text-ink-muted">
                    {calcEconomy(stats.runs, stats.balls)}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
