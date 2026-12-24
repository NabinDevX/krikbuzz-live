import { sql, tick } from '../../packages/database/src'
import { WebSocket } from 'ws'
if (process.env.KRIKBUZZ_TEST !== '1')
  throw Error(
    'Set KRIKBUZZ_TEST=1 with an isolated test database and simulator paused',
  )
const urls = (process.env.TEST_WS_URLS ?? 'ws://127.0.0.1:4000/ws').split(',')
const [[initial]] = await Promise.all([
  sql`select seq from matches where id='demo'`,
])
const start = Number(initial!.seq),
  observations = new Map<number, number[]>()
let duplicates = 0,
  gaps = 0
function peer(i: number) {
  let cursor = start,
    ws: WebSocket
  function connect() {
    return new Promise<void>((ok, fail) => {
      ws = new WebSocket(
        urls[i % urls.length] + '?matchId=demo&since=' + cursor,
      )
      ws.on('open', ok)
      ws.on('error', fail)
      ws.on('message', (raw) => {
        const e = JSON.parse(String(raw))
        if (e.type !== 'ball') return
        if (e.seq <= cursor) duplicates++
        if (e.seq > cursor + 1) gaps++
        cursor = e.seq
        const times = observations.get(cursor) ?? []
        times.push(Date.now())
        observations.set(cursor, times)
      })
    })
  }
  return { connect, close: () => ws.close(), cursor: () => cursor }
}
const peers = Array.from({ length: 50 }, (_, i) => peer(i))
async function waitFor(predicate: () => boolean) {
  const until = Date.now() + 5000
  while (!predicate()) {
    if (Date.now() > until) throw Error('Delivery timeout')
    await Bun.sleep(5)
  }
}
try {
  await Promise.all(peers.map((p) => p.connect()))
  const latencies: number[] = []
  for (let n = 1; n <= 6; n++) {
    if (n === 4) {
      peers.slice(0, 5).forEach((p) => p.close())
      await Bun.sleep(50)
    }
    const event = await tick('demo', 'single')
    if (event?.seq !== start + n)
      throw Error('Use an isolated paused simulator')
    await waitFor(() =>
      peers.slice(n >= 4 ? 5 : 0).every((p) => p.cursor() === event.seq),
    )
    const [row] =
      await sql`select extract(epoch from pg_xact_commit_timestamp(xmin))*1000 as ms from deliveries where match_id='demo' and seq=${event.seq}`
    if (!row?.ms) throw Error('Enable PostgreSQL track_commit_timestamp')
    latencies.push(
      ...observations.get(event.seq)!.map((time) => time - Number(row.ms)),
    )
  }
  const before = performance.now()
  await Promise.all(peers.slice(0, 5).map((p) => p.connect()))
  await waitFor(() => peers.every((p) => p.cursor() === start + 6))
  const replayMs = performance.now() - before
  latencies.sort((a, b) => a - b)
  const received = [...observations.values()].reduce(
    (sum, a) => sum + a.length,
    0,
  )
  const metrics = {
    clients: 50,
    deliveries: 6,
    received,
    missing: 300 - received,
    duplicates,
    gaps,
    replayMs,
    liveSamples: latencies.length,
    min: latencies[0],
    mean: latencies.reduce((a, b) => a + b, 0) / latencies.length,
    p95: latencies[Math.ceil(latencies.length * 0.95) - 1],
    p99: latencies[Math.ceil(latencies.length * 0.99) - 1],
    max: latencies.at(-1),
  }
  console.log(JSON.stringify(metrics))
  if (received !== 300 || duplicates || gaps || metrics.max! > 1000)
    throw Error('Load target failed')
} finally {
  peers.forEach((p) => p.close())
  await sql.end()
}
