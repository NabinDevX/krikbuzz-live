import { WifiOff, RefreshCw } from 'lucide-react'
import type { ConnectionStatus } from '../../lib/api/models'

export function ConnectionBadge({
  status,
  latencyMs = null,
  variant = 'card',
}: {
  status: ConnectionStatus
  latencyMs?: number | null
  variant?: 'card' | 'pill' | 'dark'
}) {
  const isConnected = status === 'Connected'
  const isReconnecting = status === 'Reconnecting' || status === 'Connecting'
  const isOffline = status === 'Offline' || status === 'Disconnected'

  if (variant === 'card') {
    return (
      <div
        className="match-card px-4 py-3.5 flex items-center justify-between gap-3"
        role="status"
        aria-live="polite"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          {isOffline ? (
            <WifiOff
              className="w-4 h-4 text-error shrink-0"
              aria-hidden="true"
            />
          ) : isReconnecting ? (
            <RefreshCw
              className="w-4 h-4 text-milestone animate-spin shrink-0"
              aria-hidden="true"
            />
          ) : (
            <span
              className="w-2.5 h-2.5 rounded-full bg-secondary-fixed-dim animate-live-dot shrink-0"
              aria-hidden="true"
            />
          )}
          <span className="text-sm font-semibold text-ink truncate">
            {isConnected
              ? 'Connected · Real-time'
              : isReconnecting
                ? `${status}…`
                : 'Offline · Cached view'}
          </span>
        </div>
        {isConnected && latencyMs !== null && (
          <span className="text-[11px] font-bold tracking-wider uppercase text-ink-muted tabular-nums shrink-0">
            WS {latencyMs}ms
          </span>
        )}
      </div>
    )
  }

  if (variant === 'dark') {
    return (
      <span
        role="status"
        aria-live="polite"
        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-white/10 border border-white/15 text-primary-fixed whitespace-nowrap"
      >
        {isOffline ? (
          <WifiOff className="w-3.5 h-3.5 text-red-300" aria-hidden="true" />
        ) : isReconnecting ? (
          <RefreshCw
            className="w-3.5 h-3.5 text-amber-300 animate-spin"
            aria-hidden="true"
          />
        ) : (
          <span
            className="w-2 h-2 rounded-full bg-secondary-container animate-live-dot"
            aria-hidden="true"
          />
        )}
        <span>{isConnected ? 'Connected' : status}</span>
        {isConnected && latencyMs !== null && (
          <span className="text-primary-fixed-dim tabular-nums">
            · {latencyMs}ms
          </span>
        )}
      </span>
    )
  }

  return (
    <span
      role="status"
      aria-live="polite"
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold whitespace-nowrap ${
        isConnected
          ? 'bg-secondary-container text-on-secondary-fixed'
          : isReconnecting
            ? 'bg-amber-100 text-amber-900'
            : 'bg-error-container text-on-error-container'
      }`}
    >
      {isOffline ? (
        <WifiOff className="w-3.5 h-3.5" aria-hidden="true" />
      ) : isReconnecting ? (
        <RefreshCw className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
      ) : (
        <span
          className="w-1.5 h-1.5 rounded-full bg-primary animate-live-dot"
          aria-hidden="true"
        />
      )}
      {status}
    </span>
  )
}
