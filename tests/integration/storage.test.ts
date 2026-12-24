import { test, expect, afterAll } from 'bun:test'
import { sql, tick } from '../../packages/database/src'
import { startInnings } from '../../packages/engine/src'
import { recoverAnnotations } from '../../apps/worker/src/recovery'
import { connect, allowed } from '../../packages/redis/src'
if (process.env.KRIKBUZZ_TEST !== '1')
  throw Error('Use an isolated test database and KRIKBUZZ_TEST=1')
afterAll(() => sql.end())
test('migration 8 restores running boundary totals and preserves innings transitions', async () => {
  const migration = await Bun.file(
    new URL('../../packages/database/src/boundary_counts.sql', import.meta.url),
  ).text()
  const id = 'legacy-' + crypto.randomUUID()
  await sql`insert into matches(id,home,away,state) select ${id},home,away,${sql.json(startInnings())} from matches where id='demo'`
  for (const outcome of ['four', 'single', 'six', 'dot'] as const)
    await tick(id, outcome)
  await sql.begin(async (tx) => {
    const original =
      await tx`select seq, event from deliveries where match_id=${id} order by seq`
    // Recreate old snapshots, followed by a mixed-version snapshot with stale zeros.
    for (const row of original) {
      const legacy = structuredClone(row.event)
      for (const stats of legacy.state.batters) {
        if (row.seq === 4) {
          stats.fours = stats.sixes = 0
        } else {
          delete stats.fours
          delete stats.sixes
        }
      }
      await tx`update deliveries set event=${tx.json(legacy)} where match_id=${id} and seq=${row.seq}`
      await tx`update outbox set event=${tx.json(legacy)} where match_id=${id} and event->>'type'='ball' and (event->>'seq')::int=${row.seq}`
      if (row.seq === 4) {
        await tx`update matches set state=${tx.json(legacy.state)} where id=${id}`
        await tx`update innings set state=${tx.json(legacy.state)} where match_id=${id}`
      }
    }
    const next = startInnings(2, 12)
    const empty = JSON.parse(
      JSON.stringify(next, (key, value) =>
        ['fours', 'sixes'].includes(key) ? undefined : value,
      ),
    )
    const other = id + '-next'
    await tx`insert into matches(id,home,away,seq,state) select ${other},home,away,seq,${tx.json(empty)} from matches where id=${id}`
    await tx`insert into deliveries(match_id,seq,innings,over_no,event) select ${other},seq,innings,over_no,jsonb_set(event,'{matchId}',to_jsonb(${other}::text)) from deliveries where match_id=${id}`
    await tx.unsafe(migration)
    const history =
      await tx`select seq,event from deliveries where match_id=${id} order by seq`
    expect([...history]).toEqual([...original])
    const queued =
      await tx`select event from outbox where match_id=${id} and event->>'type'='ball' order by id`
    expect(queued.map((row) => row.event)).toEqual(
      original.map((row) => row.event),
    )
    const [match] = await tx`select seq,state from matches where id=${id}`
    expect(match).toEqual({ seq: 4, state: original[3]!.event.state })
    const [innings] = await tx`select state from innings where match_id=${id}`
    expect(innings!.state).toEqual(match!.state)
    const [transition] =
      await tx`select seq,state from matches where id=${other}`
    expect(transition).toEqual({ seq: 4, state: next })
  })
  const ball = await tick(id, 'six')
  expect(ball!.state.batters[1]!.sixes).toBe(2)
})
test('parallel ticks serialize and persist complete outbox and job history', async () => {
  const id = 'test-' + crypto.randomUUID()
  await sql`insert into matches(id,home,away,state) select ${id},home,away,${sql.json(startInnings())} from matches where id='demo'`
  await Promise.all(Array.from({ length: 18 }, () => tick(id, 'single')))
  const rows =
    await sql`select seq,event from deliveries where match_id=${id} order by seq`
  expect(rows.map((r) => r.seq)).toEqual(
    Array.from({ length: 18 }, (_, i) => i + 1),
  )
  expect(rows.at(-1)?.event.score).toEqual({
    runs: 18,
    wickets: 0,
    overs: '3.0',
  })
  expect(
    (await sql`select count(*)::int as n from jobs where match_id=${id}`)[0]!.n,
  ).toBe(18)
  const before = rows.length
  await expect(
    sql.begin(async (tx) => {
      await tx`delete from jobs where match_id=${id}`
      throw Error('rollback')
    }),
  ).rejects.toThrow('rollback')
  expect(
    (await sql`select count(*)::int as n from jobs where match_id=${id}`)[0]!.n,
  ).toBe(before)
})
test('sliding window shared by independent connections', async () => {
  const a = connect(),
    b = connect(),
    key = crypto.randomUUID()
  try {
    await Promise.all(
      [a, b].map((r) => new Promise<void>((ok) => r.once('ready', ok))),
    )
    const results = await Promise.all(
      Array.from({ length: 6 }, (_, i) => allowed(i % 2 ? a : b, key, 100, 5)),
    )
    expect(results.filter(Boolean)).toHaveLength(5)
    await Bun.sleep(120)
    expect(await allowed(a, key, 100, 5)).toBe(true)
  } finally {
    a.disconnect()
    b.disconnect()
  }
})

test('annotation recovery only releases due failures for the recovered match', async () => {
  const id = 'recovery-' + crypto.randomUUID()
  await sql`insert into matches(id,home,away,state) select ${id},home,away,${sql.json(startInnings())} from matches where id='demo'`
  for (let n = 0; n < 7; n++) await tick(id, 'single')
  await sql`update jobs set status='failed',attempts=8,available_at=now()-interval '1 minute' where match_id=${id}`
  await sql`update jobs set available_at=now()+interval '10 minutes' where match_id=${id} and seq=7`
  expect(await recoverAnnotations('absent')).toHaveLength(0)
  expect(await recoverAnnotations(id)).toHaveLength(4)
  expect(await recoverAnnotations(id)).toHaveLength(2)
  expect(await recoverAnnotations(id)).toHaveLength(0)
  const deferred =
    await sql`select seq from jobs where match_id=${id} and status='failed'`
  expect(deferred.map((row) => row.seq)).toEqual([7])
})
