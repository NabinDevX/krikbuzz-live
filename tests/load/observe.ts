import { WebSocket } from 'ws'

// Public, read-only check. No database, credentials or simulator control.
const base = new URL(process.argv[2] ?? '')
if (
  !['http:', 'https:'].includes(base.protocol) ||
  base.username ||
  base.password
)
  throw Error('Pass a public HTTP(S) origin without credentials')
async function get(path: string) {
  const response = await fetch(new URL('/api/' + path, base), {
    signal: AbortSignal.timeout(8000),
  })
  if (!response.ok) throw Error(path + ' failed with HTTP ' + response.status)
  return response.json()
}
if (
  (await get('health')).status !== 'ok' ||
  (await get('ready')).status !== 'ready'
)
  throw Error('Deployment is unavailable')
const demo = (await get('matches')).matches.find(
  (m: { id: string }) => m.id === 'demo',
)
if (!Number.isSafeInteger(demo?.seq)) throw Error('Missing demo match')
const url = new URL('/ws', base)
url.protocol = base.protocol === 'https:' ? 'wss:' : 'ws:'
const start = demo.seq
let failure: Error | undefined
let liveStart = Infinity
let replaying = false
const samples: number[] = []
const times = new Map<number, number[]>()
function peer(i: number) {
  let seq = start
  let socket: WebSocket | undefined
  let ready = false
  return {
    cursor: () => seq,
    ready: () => ready,
    connect() {
      ready = false
      const ws = new WebSocket(
        url.href + '?matchId=demo&since=' + seq + '&notifyReady=1',
        { origin: base.origin, handshakeTimeout: 8000 },
      )
      socket = ws
      ws.on('error', (error) => {
        failure = error
      })
      ws.on('close', () => {
        if (socket === ws) failure = Error('Unexpected disconnect')
      })
      ws.on('message', (data) => {
        if (ws !== socket) return
        try {
          const e = JSON.parse(String(data))
          if (e.type === 'caught_up') {
            ready = true
            return
          }
          if (e.type !== 'ball') return
          if (e.seq !== seq + 1) throw Error('Gap or duplicate on client ' + i)
          seq = e.seq
          if (seq <= liveStart || seq > liveStart + 6 || (replaying && i < 5))
            return
          const now = Date.now()
          const delay = now - Date.parse(e.scoredAt)
          if (!Number.isFinite(delay))
            throw Error('Missing server scoring timestamp')
          samples.push(delay)
          const group = times.get(seq) ?? []
          group.push(now)
          times.set(seq, group)
        } catch (err) {
          failure = err as Error
        }
      })
    },
    close() {
      const ws = socket
      socket = undefined
      ws?.close()
    },
  }
}
const peers = Array.from({ length: 50 }, (_, i) => peer(i))
async function wait(until: () => boolean) {
  const deadline = performance.now() + 18000
  while (!until()) {
    if (failure) throw failure
    if (performance.now() > deadline)
      throw Error('Timed out waiting for connections or demo deliveries')
    await Bun.sleep(10)
  }
  if (failure) throw failure
}
try {
  peers.forEach((p) => p.connect())
  await wait(() => peers.every((p) => p.ready()))
  liveStart = Math.max(...peers.map((p) => p.cursor()))
  await wait(() => peers.every((p) => p.cursor() >= liveStart + 3))
  const returning = peers.slice(0, 5)
  returning.forEach((p) => p.close())
  await wait(() => peers.slice(5).every((p) => p.cursor() >= liveStart + 6))
  replaying = true
  const before = performance.now()
  returning.forEach((p) => p.connect())
  await wait(() =>
    returning.every((p) => p.ready() && p.cursor() >= liveStart + 6),
  )
  const replayMs = Math.round(performance.now() - before)
  const { balls } = await get('matches/demo/balls?since=' + liveStart)
  if (
    balls.length < 6 ||
    balls.some((b: { seq: number }, i: number) => b.seq !== liveStart + i + 1)
  )
    throw Error('HTTP replay mismatch')
  const timestamps = balls
    .slice(0, 6)
    .map((b: { scoredAt: string }) => Date.parse(b.scoredAt))
  const maxIntervalMs = Math.max(
    ...timestamps.slice(1).map((t: number, i: number) => t - timestamps[i]),
  )
  const maxSpreadMs = Math.max(
    ...[...times.values()].map((t) => Math.max(...t) - Math.min(...t)),
  )
  const maxDelayMs = Math.max(...samples)
  console.log(
    JSON.stringify({
      clients: 50,
      liveStart,
      deliveries: 6,
      liveSamples: samples.length,
      returning: 5,
      replayMs,
      maxIntervalMs,
      maxSpreadMs,
      maxDelayMs,
    }),
  )
  if (
    samples.length !== 285 ||
    !Number.isFinite(maxIntervalMs) ||
    maxIntervalMs > 3000 ||
    maxSpreadMs >= 1000 ||
    maxDelayMs >= 1000 ||
    Math.min(...samples) < 0
  )
    throw Error(
      'Live check failed. Check clock synchronization, worker and network latency.',
    )
} finally {
  peers.forEach((p) => p.close())
}
