import { useEffect, useEffectEvent, useState } from 'react'
import { api } from '../lib/api/client'
import type {
  BallEvent,
  ConnectionStatus,
  MatchSummary,
} from '../lib/api/models'

const CACHE_PREFIX = 'krikbuzz-offline-balls:'

export function readCachedBalls(id: string): BallEvent[] {
  try {
    const raw = localStorage.getItem(CACHE_PREFIX + id)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as BallEvent[]) : []
  } catch {
    return []
  }
}

function writeCachedBalls(id: string, balls: BallEvent[]) {
  try {
    localStorage.setItem(CACHE_PREFIX + id, JSON.stringify(balls.slice(-50)))
  } catch {
    // Ignore storage quota issues
  }
}

export interface FeedState {
  reconnect: () => void
  balls: BallEvent[]
  status: ConnectionStatus
  lastSeq: number
  lastLatencyMs: number | null
  offlineSnapshot: boolean
}

export function useFeed(
  id: string,
  refresh: (type?: string) => void,
  options: { notifyWickets?: boolean } = {},
): FeedState {
  const [attempt, retry] = useState(0)
  const { notifyWickets = false } = options
  const [balls, setBalls] = useState<BallEvent[]>(() => readCachedBalls(id))
  const [status, setStatus] = useState<ConnectionStatus>(() =>
    typeof navigator !== 'undefined' && !navigator.onLine
      ? 'Offline'
      : 'Connecting',
  )
  const [lastLatencyMs, setLastLatencyMs] = useState<number | null>(null)
  const [offlineSnapshot, setOfflineSnapshot] = useState(
    () => readCachedBalls(id).length > 0,
  )

  // A change in notification preference must not interrupt the live socket.
  const notifyWicket = useEffectEvent(async (ball: BallEvent) => {
    if (
      !notifyWickets ||
      typeof Notification === 'undefined' ||
      Notification.permission !== 'granted'
    )
      return
    const title = 'Wicket! · Krikbuzz Live'
    const notification = {
      body: `Over ${ball.over} · Score now ${ball.score.runs}/${ball.score.wickets} (${ball.score.overs} ov)`,
      icon: '/favicon.svg',
      tag: `wicket-${id}-${ball.seq}`,
      data: { matchId: id },
    }
    try {
      // Mobile browsers may require notifications from the service worker.
      const registration = await navigator.serviceWorker?.getRegistration()
      if (registration?.active) {
        await registration.showNotification(title, notification)
        return
      }
    } catch {
      // Try the page notification API below.
    }
    try {
      new Notification(title, notification)
    } catch {
      // Permission or platform support may have changed since opt-in.
    }
  })

  useEffect(() => {
    const cached = readCachedBalls(id)
    setBalls(cached)
    setOfflineSnapshot(cached.length > 0)

    let cursor = cached.at(-1)?.seq ?? 0
    let closed = false
    let initialized = cursor > 0
    let delay = 250
    let live = false
    let socket: WebSocket | undefined
    let timer: ReturnType<typeof setTimeout> | undefined
    let connectedAt = 0

    const handleOnline = () => {
      if (closed) return
      setStatus('Reconnecting')
      delay = 250
      if (!socket || socket.readyState === WebSocket.CLOSED) connect()
    }
    const handleOffline = () => {
      if (closed) return
      socket?.close()
      setStatus('Offline')
      setOfflineSnapshot(true)
    }

    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)

    async function connect() {
      if (
        closed ||
        socket?.readyState === WebSocket.OPEN ||
        socket?.readyState === WebSocket.CONNECTING
      )
        return
      clearTimeout(timer)
      if (!navigator.onLine) {
        setStatus('Offline')
        setOfflineSnapshot(true)
        return
      }
      // A new browser only displays the last 50 balls. Reconnecting browsers
      // always resume at the exact last accepted delivery.
      if (!initialized) {
        initialized = true
        try {
          const { matches } = await api<{ matches: MatchSummary[] }>('matches')
          const current = matches.find((m) => m.id === id)
          if (closed || socket) return
          if (current) cursor = Math.max(0, current.seq - 50)
        } catch {
          if (closed || socket) return
          cursor = 0
        }
        if (closed || socket || !navigator.onLine) return
      }
      const url = new URL('/ws', window.location.origin)
      url.protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
      url.searchParams.set('matchId', id)
      url.searchParams.set('since', String(cursor))
      url.searchParams.set('notifyReady', '1')
      connectedAt = performance.now()
      try {
        socket = new WebSocket(url)
      } catch {
        setStatus('Reconnecting')
        timer = setTimeout(connect, delay + Math.random() * delay * 0.25)
        delay = Math.min(delay * 2, 8000)
        return
      }

      socket.onopen = () => {
        if (closed) return
        delay = 250
        setStatus('Connected')
        setOfflineSnapshot(false)
        setLastLatencyMs(
          Math.max(1, Math.round(performance.now() - connectedAt)),
        )
      }

      socket.onmessage = ({ data }) => {
        if (closed) return
        let event: Record<string, any>
        try {
          event = JSON.parse(data)
        } catch {
          return
        }
        if (event.type === 'caught_up') {
          live = true
          return
        }
        if (event.type !== 'ball') {
          refresh(event.type)
          return
        }
        const ball = event as BallEvent
        if (ball.seq <= cursor) return
        if (ball.seq !== cursor + 1) {
          socket?.close()
          return
        }
        cursor = ball.seq
        setBalls((previous) => {
          const next = [...previous.slice(-49), ball]
          writeCachedBalls(id, next)
          return next
        })
        if (live && ball.isWicket) void notifyWicket(ball)
      }

      socket.onerror = () => {
        // onclose will trigger reconnection
      }

      socket.onclose = () => {
        live = false
        if (!closed) {
          setStatus(navigator.onLine ? 'Reconnecting' : 'Offline')
          if (!navigator.onLine) setOfflineSnapshot(true)
          timer = setTimeout(connect, delay + Math.random() * delay * 0.25)
          delay = Math.min(delay * 2, 8000)
        }
      }
    }

    connect()
    return () => {
      closed = true
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
      if (timer) clearTimeout(timer)
      socket?.close()
    }
  }, [id, refresh, attempt])

  return {
    reconnect: () => {
      setStatus('Reconnecting')
      retry((value) => value + 1)
    },
    balls,
    status,
    lastSeq: balls.at(-1)?.seq ?? 0,
    lastLatencyMs,
    offlineSnapshot,
  }
}
