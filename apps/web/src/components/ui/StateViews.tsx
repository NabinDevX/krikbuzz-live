import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  Inbox,
  Lock,
  LogIn,
  RefreshCw,
  SearchX,
  WifiOff,
} from 'lucide-react'
import { session } from '../../lib/auth/session'
import { Skeleton } from './skeleton'

export function MatchCardSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div
      className="grid grid-cols-1 md:grid-cols-2 gap-4"
      aria-busy="true"
      aria-label="Loading matches"
    >
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="match-card space-y-4 p-5">
          <div className="flex justify-between items-center">
            <Skeleton className="h-3.5 w-24" />
            <Skeleton className="h-5 w-14 rounded-full" />
          </div>
          <div className="space-y-3">
            <div className="flex justify-between items-center">
              <div className="flex items-center gap-2.5">
                <Skeleton className="h-7 w-7 rounded-full" />
                <Skeleton className="h-4 w-32" />
              </div>
              <Skeleton className="h-4 w-16" />
            </div>
            <div className="flex justify-between items-center">
              <div className="flex items-center gap-2.5">
                <Skeleton className="h-7 w-7 rounded-full" />
                <Skeleton className="h-4 w-28" />
              </div>
              <Skeleton className="h-4 w-16" />
            </div>
          </div>
          <div className="pt-3 border-t border-border-subtle flex justify-between">
            <Skeleton className="h-3.5 w-20" />
            <Skeleton className="h-3.5 w-16" />
          </div>
        </div>
      ))}
    </div>
  )
}

export function PanelSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-3" aria-busy="true">
      {Array.from({ length: rows }).map((_, i) => (
        <Skeleton key={i} className="h-11 rounded-lg" />
      ))}
    </div>
  )
}

export function EmptyState({
  title,
  description,
  actionLabel,
  actionTo,
  onAction,
}: {
  title: string
  description: string
  actionLabel?: string
  actionTo?: string
  onAction?: () => void
}) {
  return (
    <div className="match-card p-8 text-center flex flex-col items-center gap-3">
      <span className="w-12 h-12 rounded-xl bg-surface-low text-ink-muted flex items-center justify-center">
        <Inbox className="w-6 h-6" aria-hidden="true" />
      </span>
      <div className="space-y-1 max-w-md">
        <h3 className="font-display text-lg font-semibold text-ink">{title}</h3>
        <p className="text-sm text-ink-muted">{description}</p>
      </div>
      {actionLabel && actionTo && (
        <Link
          to={actionTo}
          className="mt-1 inline-flex items-center px-4 py-2 rounded-lg bg-primary-container text-white text-sm font-semibold hover:bg-primary transition-colors"
        >
          {actionLabel}
        </Link>
      )}
      {actionLabel && onAction && !actionTo && (
        <button
          type="button"
          onClick={onAction}
          className="mt-1 inline-flex items-center px-4 py-2 rounded-lg bg-primary-container text-white text-sm font-semibold hover:bg-primary transition-colors cursor-pointer"
        >
          {actionLabel}
        </button>
      )}
    </div>
  )
}

export function ErrorState({
  title = 'Something went wrong',
  description = 'We could not load this data right now. Please try again.',
  onRetry,
}: {
  title?: string
  description?: string
  onRetry?: () => void
}) {
  return (
    <div
      className="match-card p-6 sm:p-8 text-center flex flex-col items-center gap-3 border-error/25"
      role="alert"
    >
      <span className="w-12 h-12 rounded-xl bg-error-container text-error flex items-center justify-center">
        <AlertTriangle className="w-6 h-6" aria-hidden="true" />
      </span>
      <div className="space-y-1 max-w-md">
        <h3 className="font-display text-lg font-semibold text-ink">{title}</h3>
        <p className="text-sm text-ink-muted">{description}</p>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-1 inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-primary-container text-white text-sm font-semibold hover:bg-primary transition-colors cursor-pointer"
        >
          <RefreshCw className="w-4 h-4" aria-hidden="true" />
          Retry
        </button>
      )}
    </div>
  )
}

export function OfflineBanner({
  lastSeq,
  matchLabel,
  scoreLabel,
  onReconnect,
}: {
  lastSeq?: number
  matchLabel?: string
  scoreLabel?: string
  onReconnect?: () => void
}) {
  const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true

  return (
    <div
      className="space-y-2.5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-amber-950"
      role="status"
      aria-live="polite"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 text-sm">
          <WifiOff
            className="h-4 w-4 shrink-0 text-amber-700"
            aria-hidden="true"
          />
          <span>
            <strong>
              {isOnline ? 'Reconnecting.' : 'Offline scorecard mode.'}
            </strong>
            {lastSeq ? ` Showing saved snapshot (delivery #${lastSeq}).` : ''}{' '}
            Live updates will resume automatically.
          </span>
        </div>
        {onReconnect && (
          <button
            type="button"
            onClick={onReconnect}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-950 hover:bg-amber-100"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Reconnect
          </button>
        )}
      </div>
      {(matchLabel || scoreLabel) && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200/80 bg-white px-3.5 py-2 text-xs">
          <div className="flex items-center gap-2">
            <span className="rounded bg-surface-high px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-ink-muted">
              Cached
            </span>
            <span className="font-semibold text-ink">
              {matchLabel ?? 'Match scorecard'}
            </span>
          </div>
          {scoreLabel && (
            <span className="font-bold text-primary tabular-nums">
              {scoreLabel}
            </span>
          )}
        </div>
      )}
    </div>
  )
}

export function UnauthorizedState() {
  const role = session((state) => state.role)
  const isAdmin = role === 'admin'
  const title = isAdmin
    ? 'Fan account required'
    : 'Administrator access required'
  const description = isAdmin
    ? 'This page is for fans. You can manage matches from the admin dashboard or sign out to use a fan account.'
    : 'Only approved administrators can open the admin dashboard.'
  return (
    <div className="my-8 mx-auto flex max-w-lg flex-col items-center gap-4 match-card p-8 text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-error-container text-error">
        <Lock className="h-7 w-7" aria-hidden="true" />
      </span>
      <div className="space-y-1.5">
        <h1 className="font-display text-2xl font-bold text-ink">{title}</h1>
        <p className="text-sm text-ink-muted">{description}</p>
      </div>
      <div className="flex flex-wrap justify-center gap-3">
        <Link
          to={isAdmin ? '/admin' : role === 'fan' ? '/fan/' : '/'}
          className="rounded-lg border border-outline-variant bg-white px-4 py-2 text-sm font-semibold text-primary hover:bg-surface-low"
        >
          {isAdmin ? 'Back to Admin Dashboard' : 'Back to Matches'}
        </Link>
        {!role && (
          <Link
            to="/login"
            className="rounded-lg border border-outline-variant bg-white px-4 py-2 text-sm font-semibold text-primary hover:bg-surface-low"
          >
            Sign In
          </Link>
        )}
        {!isAdmin && (
          <Link
            to="/admin/request"
            className="rounded-lg bg-primary-container px-4 py-2 text-sm font-semibold text-white hover:bg-primary"
          >
            Request Admin Access
          </Link>
        )}
      </div>
    </div>
  )
}

export function SessionExpiredBanner({
  onDismiss,
}: {
  onDismiss?: () => void
}) {
  return (
    <div
      className="rounded-xl bg-error-container/70 border border-error/30 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-on-error-container"
      role="alert"
    >
      <div className="flex items-center gap-2.5 text-sm">
        <LogIn className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span>
          Your session expired. Please sign in again to submit predictions or
          chat.
        </span>
      </div>
      <div className="flex items-center gap-2">
        <Link
          to="/login"
          className="px-3 py-1.5 rounded-lg bg-primary-container text-white text-xs font-semibold hover:bg-primary"
        >
          Sign In
        </Link>
        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            className="text-xs font-semibold px-2 py-1 rounded hover:bg-black/5 cursor-pointer"
          >
            Dismiss
          </button>
        )}
      </div>
    </div>
  )
}

export function NotFoundPage() {
  return (
    <div className="max-w-lg mx-auto my-12 match-card p-8 sm:p-10 text-center flex flex-col items-center gap-4">
      <span className="w-16 h-16 rounded-2xl bg-primary-fixed text-on-primary-fixed flex items-center justify-center">
        <SearchX className="w-8 h-8" aria-hidden="true" />
      </span>
      <p className="text-xs font-bold tracking-widest uppercase text-secondary">
        Error 404
      </p>
      <h1 className="font-display text-3xl font-bold text-ink">
        Page not found
      </h1>
      <p className="text-sm text-ink-muted max-w-sm">
        The match or page you are looking for does not exist or may have been
        moved.
      </p>
      <div className="flex flex-wrap justify-center gap-3 pt-2">
        <Link
          to="/"
          className="px-5 py-2.5 rounded-lg bg-primary-container text-white text-sm font-semibold hover:bg-primary transition-colors"
        >
          Go to Match Centre
        </Link>
        <Link
          to="/matches/demo"
          className="px-5 py-2.5 rounded-lg border border-outline-variant bg-white text-primary text-sm font-semibold hover:bg-surface-low transition-colors"
        >
          Open Live Demo
        </Link>
      </div>
    </div>
  )
}
