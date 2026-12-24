import { getOutcomeChipMeta } from '../../lib/utils/format'

export function BallChip({
  outcome,
  size = 'md',
  darkSurface = false,
}: {
  outcome: string
  size?: 'sm' | 'md' | 'lg'
  darkSurface?: boolean
}) {
  const { label, tone, ariaLabel } = getOutcomeChipMeta(outcome)

  const sizeClass =
    size === 'sm'
      ? 'min-w-7 h-7 px-1.5 text-[11px]'
      : size === 'lg'
        ? 'min-w-9 h-9 px-2 text-sm'
        : 'min-w-8 h-8 px-1.5 text-xs'

  const toneClass =
    tone === 'boundary'
      ? 'bg-secondary-container text-on-secondary-fixed font-bold'
      : tone === 'wicket'
        ? 'bg-wicket text-white font-bold'
        : tone === 'extra'
          ? darkSurface
            ? 'bg-amber-400/20 text-amber-200 border border-amber-300/30 font-semibold'
            : 'bg-amber-50 text-amber-800 border border-amber-200 font-semibold'
          : darkSurface
            ? 'bg-white/15 text-white font-semibold'
            : 'bg-surface-low text-primary border border-border-subtle font-semibold'

  return (
    <span
      role="img"
      aria-label={ariaLabel}
      title={ariaLabel}
      className={`inline-flex items-center justify-center rounded-full tabular-nums shrink-0 ${sizeClass} ${toneClass}`}
    >
      {label}
    </span>
  )
}
