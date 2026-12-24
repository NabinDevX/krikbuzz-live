import { Trophy } from 'lucide-react'

export function BrandMark({ compact = false }: { compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5 shrink-0">
      <span
        className="w-9 h-9 rounded-lg bg-primary-container text-secondary-container flex items-center justify-center shadow-sm"
        aria-hidden="true"
      >
        <Trophy className="w-5 h-5" strokeWidth={2.2} />
      </span>
      {!compact && (
        <span className="font-display text-xl sm:text-2xl font-extrabold tracking-tight text-primary leading-none">
          Krikbuzz Live
        </span>
      )}
    </span>
  )
}
