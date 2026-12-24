import { hostname } from 'node:os'
import { sql, tick } from '@krikbuzz/database'
import { connect } from '@krikbuzz/redis'
import { sendWicketAlerts } from './push'
import { recoverAnnotations } from './recovery'
import {
  generateCommentaryBatch,
  generateHighlights,
  getProviderUsage,
} from '@krikbuzz/ai'
import { overs, result, type Score, type Outcome } from '@krikbuzz/engine'
import { loadServerEnv } from '@krikbuzz/env'
import { createLogger } from '@krikbuzz/logger'

const log = createLogger('worker')
const workerEnv = loadServerEnv({
  ai: process.env.NODE_ENV === 'production',
})
const publisher = connect()
const jobDispatcher = connect()
const jobConsumer = connect()
const jobStream = 'krikbuzz:ai:jobs'
const jobGroup = 'commentary-workers'
const consumer = `${hostname()}-${process.pid}-${crypto.randomUUID()}`
const recoveryIdleMs = 120000
const batchSize = 5
const sample: Outcome[] = [
  'dot',
  'dot',
  'single',
  'single',
  'single',
  'double',
  'four',
  'six',
  'wide',
  'triple',
  'wicket',
  'no-ball',
  'leg-bye',
  'bye',
]
const interval = workerEnv.SIMULATOR_INTERVAL_MS
let active = true
let lastUsageLog = Date.now()

for (const signal of ['SIGTERM', 'SIGINT'] as const)
  process.on(signal, () => {
    active = false
  })

async function loop(delay: number, work: () => Promise<unknown>) {
  while (active) {
    try {
      await work()
    } catch (error) {
      log.error({ err: error }, 'Worker operation failed; retrying')
    }
    await Bun.sleep(delay)
  }
}

async function publish() {
  await sql.begin(async (tx) => {
    const rows =
      await tx`select * from outbox order by id limit 100 for update skip locked`
    for (const row of rows) {
      await publisher.publish(
        'krikbuzz:match:' + row.match_id,
        JSON.stringify(row.event),
      )
      await tx`delete from outbox where id=${row.id}`
    }
  })
}

function jobId(job: { match_id: string; seq: number; kind: string }) {
  return `${job.match_id}:${job.seq}:${job.kind}`
}

function markerKey(id: string) {
  return `krikbuzz:ai:queued:${id}`
}

async function dispatchJobs() {
  const jobs = await sql`
    select match_id,seq,kind
    from jobs
    where (status='pending' and available_at<=clock_timestamp())
       or (status='processing' and claimed_at<clock_timestamp()-interval '120 seconds')
    order by seq
    limit 100
  `
  for (const job of jobs) {
    const id = jobId({
      match_id: String(job.match_id),
      seq: Number(job.seq),
      kind: String(job.kind),
    })
    const marked = await jobDispatcher.set(markerKey(id), '1', 'EX', 180, 'NX')
    if (marked !== 'OK') continue
    try {
      await jobDispatcher.xadd(
        jobStream,
        'MAXLEN',
        '~',
        '10000',
        '*',
        'job',
        JSON.stringify({
          matchId: String(job.match_id),
          seq: Number(job.seq),
          kind: String(job.kind),
        }),
      )
    } catch (error) {
      await jobDispatcher.del(markerKey(id))
      throw error
    }
  }
}

type WorkItem = {
  match_id: string
  seq: number
  kind: string
  attempts: number
  event: Record<string, unknown>
}

async function claimBatch(wake: {
  matchId: string
  seq: number
  kind: string
}): Promise<WorkItem[]> {
  return sql.begin(async (tx) => {
    const rows = await tx`
      select j.match_id,j.seq,j.kind,j.attempts,d.event
      from jobs j
      join deliveries d using(match_id,seq)
      where j.match_id=${wake.matchId}
        and j.kind=${wake.kind}
        and ((j.status='pending' and j.available_at<=clock_timestamp())
          or (j.status='processing' and j.claimed_at<clock_timestamp()-interval '120 seconds'))
      order by (j.attempts>=8), j.seq
      limit ${wake.kind === 'commentary' ? batchSize : 1}
      for update of j skip locked
    `
    const claimed: WorkItem[] = []
    for (const row of rows) {
      await tx`
        update jobs
        set status='processing',claimed_at=clock_timestamp(),attempts=attempts+1
        where match_id=${row.match_id} and seq=${row.seq} and kind=${row.kind}
      `
      claimed.push({
        match_id: row.match_id,
        seq: Number(row.seq),
        kind: row.kind,
        attempts: Number(row.attempts) + 1,
        event: row.event,
      })
    }
    return claimed
  })
}

async function retryBatch(batch: WorkItem[], error: unknown) {
  for (const job of batch) {
    const delay = Math.min(1000 * 2 ** Math.min(job.attempts - 1, 8), 300000)
    const retryAt = new Date(
      Date.now() + Math.round(delay * (0.5 + Math.random())),
    )
    const status = job.attempts >= 8 ? 'failed' : 'pending'
    await sql`
      update jobs
      set status=${status},claimed_at=null,available_at=${retryAt}
      where match_id=${job.match_id} and seq=${job.seq} and kind=${job.kind}
        and status='processing'
    `
    await jobDispatcher.del(markerKey(jobId(job)))
  }
  log.warn(
    {
      jobs: batch.map(({ match_id, seq, kind, attempts }) => ({
        matchId: match_id,
        seq,
        kind,
        attempts,
      })),
      error: error instanceof Error ? error.message : 'AI generation failed',
    },
    'AI annotations deferred; no deterministic replacement was published',
  )
}

async function generateBatch(batch: WorkItem[]) {
  const job = batch[0]!
  if (job.kind === 'innings_summary') {
    const state = job.event.state as Score
    const [best] =
      await sql`select number,runs from overs where match_id=${job.match_id} and innings=${state.innings} order by runs desc,number limit 1`
    const [teams] =
      await sql`select h.name as home,a.name as away from matches m join teams h on h.id=m.home join teams a on a.id=m.away where m.id=${job.match_id}`
    const batting = state.innings % 2 ? teams!.home : teams!.away
    const bowling = state.innings % 2 ? teams!.away : teams!.home
    const runs = state.batters.map((b) => b.runs)
    const wickets = state.bowlers.map((b) => b.wickets)
    const top = Math.max(...runs),
      lead = Math.max(...wickets)
    const facts = [
      `${batting} finished on ${state.runs}/${state.wickets} in ${overs(state.balls)} overs.`,
      `The batters hit ${state.batters.reduce((sum, b) => sum + b.boundaries, 0)} boundaries.`,
      `Extras contributed ${state.extras} runs.`,
      result(state) ?? `${bowling} need ${state.runs + 1} to win.`,
    ]
    if (best)
      facts.push(
        `Over ${best.number} was the most productive with ${best.runs} runs.`,
      )
    if (top)
      facts.push(
        `${batting} Player ${runs.indexOf(top) + 1} top-scored with ${top}.`,
      )
    if (lead)
      facts.push(
        `${bowling} Player ${wickets.indexOf(lead) + 1} took ${lead} wickets.`,
      )
    const summary = await generateHighlights(facts)
    return {
      provider: summary.provider,
      items: [{ seq: job.seq, text: summary.text }],
    }
  }
  return generateCommentaryBatch(
    batch.map(({ seq, kind, event }) => {
      const { outcome, over, runs, score, isWicket, isLegal } = event
      return {
        seq,
        kind,
        event: { outcome, over, runs, score, isWicket, isLegal },
      }
    }),
  )
}

async function persistBatch(batch: WorkItem[]) {
  const generated = await generateBatch(batch)
  const bySeq = new Map<number, string | string[]>(
    generated.items.map((item) => [item.seq, item.text]),
  )
  await sql.begin(async (tx) => {
    for (const job of batch) {
      const text = bySeq.get(job.seq)
      if (!text) throw new Error('AI commentary item is missing')
      const event = {
        type: job.kind,
        seq: job.seq,
        source: generated.provider,
        text,
      }
      const [created] = await tx`
        insert into annotations(match_id,seq,kind,payload)
        values(${job.match_id},${job.seq},${job.kind},${tx.json(event)})
        on conflict(match_id,seq,kind) do nothing
        returning seq
      `
      if (created)
        await tx`insert into outbox(match_id,event) values(${job.match_id},${tx.json(event)})`
      await tx`
        update jobs set status='done',claimed_at=null
        where match_id=${job.match_id} and seq=${job.seq} and kind=${job.kind}
      `
    }
  })
  for (const job of batch) await jobDispatcher.del(markerKey(jobId(job)))
}

function parseWake(fields: string[]) {
  const encoded = fields[fields.indexOf('job') + 1]
  if (!encoded) throw new Error('AI job stream entry is missing its payload')
  const job = JSON.parse(encoded)
  if (
    typeof job.matchId !== 'string' ||
    !Number.isInteger(job.seq) ||
    typeof job.kind !== 'string'
  )
    throw new Error('AI job stream entry has an invalid payload')
  return {
    matchId: job.matchId as string,
    seq: job.seq as number,
    kind: job.kind as string,
  }
}

async function acknowledge(entryId: string) {
  await jobConsumer.xack(jobStream, jobGroup, entryId)
}

async function processWake(entryId: string, fields: string[]) {
  let wake: ReturnType<typeof parseWake>
  try {
    wake = parseWake(fields)
  } catch (error) {
    log.error({ err: error }, 'Discarding invalid AI job notification')
    await acknowledge(entryId)
    return
  }

  const batch = await claimBatch(wake)
  if (batch.length === 0) {
    const [job] = await sql`
      select status from jobs
      where match_id=${wake.matchId} and seq=${wake.seq} and kind=${wake.kind}
    `
    await acknowledge(entryId)
    if (!job || job.status === 'done' || job.status === 'failed')
      await jobDispatcher.del(
        markerKey(
          jobId({
            match_id: wake.matchId,
            seq: wake.seq,
            kind: wake.kind,
          }),
        ),
      )
    return
  }

  try {
    await persistBatch(batch)
    // Keep recovery failures separate from the already committed annotations.
    await recoverAnnotations(wake.matchId).catch((err) => {
      log.warn({ err }, 'Failed to reopen deferred AI jobs')
    })
  } catch (error) {
    await retryBatch(batch, error)
  }
  await acknowledge(entryId)
}

async function recoverPending() {
  const result = await jobConsumer.xautoclaim(
    jobStream,
    jobGroup,
    consumer,
    recoveryIdleMs,
    '0-0',
    'COUNT',
    10,
  )
  const entries = result[1] as Array<[string, string[]]>
  for (const [entryId, fields] of entries) await processWake(entryId, fields)
  return entries.length > 0
}

async function consumeJobs() {
  let lastRecovery = 0
  let groupReady = false
  while (active) {
    try {
      if (!groupReady) {
        try {
          await jobDispatcher.xgroup(
            'CREATE',
            jobStream,
            jobGroup,
            '0',
            'MKSTREAM',
          )
        } catch (error) {
          if (!(error instanceof Error) || !error.message.includes('BUSYGROUP'))
            throw error
        }
        groupReady = true
      }

      if (Date.now() - lastRecovery >= 10000) {
        lastRecovery = Date.now()
        if (await recoverPending()) continue
      }
      const response = await jobConsumer.xreadgroup(
        'GROUP',
        jobGroup,
        consumer,
        'COUNT',
        1,
        'BLOCK',
        1000,
        'STREAMS',
        jobStream,
        '>',
      )
      if (!response) continue
      const entries = response[0]?.[1] as Array<[string, string[]]> | undefined
      const entry = entries?.[0]
      if (entry) await processWake(entry[0], entry[1])
    } catch (error) {
      groupReady = false
      log.error({ err: error }, 'AI job consumer unavailable; retrying')
      await Bun.sleep(1000)
    }
  }
}

async function logUsage() {
  if (Date.now() - lastUsageLog < 60000) return
  lastUsageLog = Date.now()
  log.info(
    { providers: getProviderUsage(), scope: 'worker-process' },
    'AI provider usage snapshot',
  )
}

async function shutdown() {
  active = false
  publisher.disconnect()
  jobDispatcher.disconnect()
  jobConsumer.disconnect()
  await sql.end()
}

try {
  await Promise.all([
    loop(50, publish),
    loop(500, sendWicketAlerts),
    loop(250, dispatchJobs),
    consumeJobs(),
    loop(100, async () => {
      if (workerEnv.SIMULATOR_ENABLED)
        await tick(
          'demo',
          sample[Math.floor(Math.random() * sample.length)]!,
          interval,
        )
    }),
    loop(5000, logUsage),
  ])
} finally {
  await shutdown()
}
