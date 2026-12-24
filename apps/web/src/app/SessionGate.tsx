import { useEffect, useState } from 'react'
import { readCachedBalls } from '../hooks/useFeed'
import { ScorecardPanel } from '../components/matches/ScorecardPanel'
import { getBattingTeamName } from '../lib/utils/format'
import { Outlet, useMatch, useLocation } from 'react-router-dom'
import { apiRequest, type ApiError } from '../lib/api/client'
import { session } from '../lib/auth/session'
import { OfflineBanner } from '../components/ui/StateViews'
import { Skeleton } from '../components/ui/skeleton'

interface SessionProfile {
  id: string
  name: string
  role: 'fan' | 'admin'
}

export function SessionGate() {
  const token = session((state) => state.token)
  const authStatus = session((state) => state.authStatus)
  const authError = session((state) => state.authError)
  const match = useMatch('/matches/:id/*')
  const fanHome = useMatch('/fan')
  const location = useLocation()
  const [retry, setRetry] = useState(0)

  useEffect(() => {
    if (!token) {
      if (authStatus === 'restoring') {
        session.getState().setAuthStatus('anonymous')
      }
      return
    }

    const controller = new AbortController()
    session.getState().setAuthStatus('restoring')

    void apiRequest<{ user: SessionProfile }>('me', {
      token,
      signal: controller.signal,
    })
      .then(({ user }) => session.getState().setAuth(token, user))
      .catch((error: unknown) => {
        if (controller.signal.aborted) return
        if (error instanceof Error && (error as ApiError).status === 401) {
          session.getState().markExpired()
          return
        }
        session
          .getState()
          .setAuthStatus(
            'error',
            error instanceof Error
              ? error.message
              : 'Could not verify the saved session.',
          )
      })

    return () => controller.abort()
  }, [token, retry])

  useEffect(() => {
    const restore = () => {
      if (authStatus === 'error') setRetry((value) => value + 1)
    }
    window.addEventListener('online', restore)
    return () => window.removeEventListener('online', restore)
  }, [authStatus])
  if (
    authStatus === 'error' &&
    !navigator.onLine &&
    (match || fanHome || location.pathname === '/')
  ) {
    const last = readCachedBalls(match?.params.id ?? 'demo').at(-1)
    if (last) {
      const { batting, bowling } = getBattingTeamName(
        'Coastal XI',
        'Hill XI',
        last.innings,
      )
      return (
        <main className="mx-auto max-w-4xl space-y-4 p-4">
          <OfflineBanner
            lastSeq={last.seq}
            onReconnect={() => setRetry((current) => current + 1)}
          />
          <h1 className="text-2xl font-bold">
            {batting} {last.score.runs}/{last.score.wickets} ({last.score.overs}{' '}
            overs)
          </h1>
          <ScorecardPanel
            state={last.state}
            battingTeam={batting}
            bowlingTeam={bowling}
          />
        </main>
      )
    }
  }
  if (authStatus === 'restoring') {
    return (
      <main
        aria-label="Restoring session"
        aria-busy="true"
        className="min-h-screen bg-slate-canvas"
      >
        <div className="h-16 border-b border-border-subtle bg-white px-4 sm:px-6">
          <div className="mx-auto flex h-full max-w-7xl items-center gap-6">
            <Skeleton className="h-9 w-40 rounded-lg" />
            <Skeleton className="hidden h-4 w-72 rounded md:block" />
          </div>
        </div>
        <div className="mx-auto max-w-7xl space-y-4 px-4 py-8 sm:px-6">
          <Skeleton className="h-8 w-64" />
          <Skeleton className="h-24 rounded-2xl" />
        </div>
      </main>
    )
  }

  if (authStatus === 'error') {
    return (
      <main className="mx-auto flex min-h-screen max-w-lg flex-col justify-center gap-4 px-4">
        <div className="match-card space-y-3 p-6">
          <h1 className="font-display text-xl font-bold text-ink">
            Could not restore your session
          </h1>
          <p role="alert" className="text-sm text-ink-muted">
            {authError || 'The server could not verify this session.'}
          </p>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => setRetry((current) => current + 1)}
              className="rounded-lg bg-primary-container px-4 py-2 text-sm font-semibold text-white hover:bg-primary"
            >
              Retry
            </button>
            <button
              type="button"
              onClick={() => session.getState().signOut()}
              className="rounded-lg border border-outline-variant px-4 py-2 text-sm font-semibold text-primary hover:bg-surface-low"
            >
              Continue signed out
            </button>
          </div>
        </div>
      </main>
    )
  }

  return <Outlet />
}
