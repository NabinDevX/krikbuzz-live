import { Sparkles } from 'lucide-react'
import { getOutcomeChipMeta } from '../../lib/utils/format'
import { BallChip } from '../ui/BallChip'
import { EmptyState, PanelSkeleton } from '../ui/StateViews'
import type { AnnotationEvent, BallEvent } from '../../lib/api/models'

export function CommentaryPanel({
  annotations,
  balls,
  isPending,
  isError,
  onRetry,
  limit,
  showSummary = true,
}: {
  annotations: AnnotationEvent[]
  balls: BallEvent[]
  isPending: boolean
  isError?: boolean
  onRetry?: () => void
  limit?: number
  showSummary?: boolean
}) {
  const summary = annotations.find((a) => a.type === 'innings_summary')
  const commentaryItems = annotations.filter((a) => a.type === 'commentary')
  const bySeq = new Map(commentaryItems.map((a) => [a.seq, a]))
  // Show the committed result immediately. Replace it when AI catches up.
  for (const ball of balls) {
    if (!bySeq.has(ball.seq))
      bySeq.set(ball.seq, {
        type: 'commentary',
        seq: ball.seq,
        source: 'Scorecard',
        text: getOutcomeChipMeta(ball.outcome).ariaLabel,
      })
  }
  const displayItems = [...bySeq.values()]
    .sort((a, b) => b.seq - a.seq)
    .slice(0, limit ?? 30)
  const ballBySeq = new Map(balls.map((b) => [b.seq, b]))

  return (
    <div className="space-y-4">
      {showSummary && summary && (
        <div className="match-card overflow-hidden border-primary-container/25">
          <div className="px-5 py-3.5 bg-primary-fixed/35 border-b border-border-subtle flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-primary" aria-hidden="true" />
              <h2 className="font-display text-base font-semibold text-primary">
                AI Innings Summary
              </h2>
            </div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-primary-container tabular-nums">
              Seq #{summary.seq} · {summary.source}
            </span>
          </div>
          <ul className="p-5 space-y-2.5">
            {(Array.isArray(summary.text) ? summary.text : [summary.text])
              .slice(0, 3)
              .map((fact, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2.5 p-3 rounded-lg bg-surface-low border border-border-subtle text-sm text-ink"
                >
                  <span
                    className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${
                      idx === 0
                        ? 'bg-primary-container'
                        : idx === 1
                          ? 'bg-lime-accent'
                          : 'bg-wicket'
                    }`}
                    aria-hidden="true"
                  />
                  <span>{fact}</span>
                </li>
              ))}
          </ul>
        </div>
      )}

      <div className="match-card overflow-hidden">
        <div className="px-5 py-4 border-b border-border-subtle flex items-center justify-between gap-2">
          <h2 className="font-display text-lg font-semibold text-ink">
            Ball-by-Ball Commentary
          </h2>
          <span className="text-[11px] font-semibold text-ink-muted">
            Auto-updating
          </span>
        </div>

        <div className="p-4 sm:p-5">
          {isError && (
            <p role="status" className="text-sm text-ink-muted">
              AI commentary is unavailable.{' '}
              <button className="underline" onClick={onRetry}>
                Retry
              </button>
            </p>
          )}
          {isPending && !displayItems.length ? (
            <PanelSkeleton rows={4} />
          ) : displayItems.length === 0 ? (
            <EmptyState
              title="No commentary yet"
              description="Grounded AI commentary annotations appear here asynchronously after each committed delivery."
            />
          ) : (
            <ol className="divide-y divide-border-subtle">
              {displayItems.map((item) => {
                const matchedBall = ballBySeq.get(item.seq)
                const text = Array.isArray(item.text)
                  ? item.text.join(' · ')
                  : item.text
                return (
                  <li
                    key={`${item.type}-${item.seq}`}
                    className="py-3.5 first:pt-0 last:pb-0 flex items-start gap-3.5"
                  >
                    <div className="min-w-12 shrink-0 text-center tabular-nums">
                      <span className="block text-[11px] font-bold text-ink-muted bg-surface-low border border-border-subtle rounded px-1.5 py-0.5">
                        #{item.seq}
                      </span>
                      {matchedBall && (
                        <span className="block text-[11px] font-semibold text-ink mt-1">
                          {matchedBall.score.overs}
                        </span>
                      )}
                    </div>

                    {matchedBall && (
                      <div className="pt-0.5">
                        <BallChip outcome={matchedBall.outcome} size="sm" />
                      </div>
                    )}

                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-ink">
                          {matchedBall
                            ? `Over ${matchedBall.over} · ${matchedBall.score.runs}/${matchedBall.score.wickets}`
                            : `Delivery #${item.seq}`}
                        </span>
                        <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-surface-high text-ink-muted">
                          {item.source}
                        </span>
                      </div>
                      <p className="text-sm text-ink-muted leading-relaxed">
                        {text}
                      </p>
                    </div>
                  </li>
                )
              })}
            </ol>
          )}
        </div>
      </div>
    </div>
  )
}
