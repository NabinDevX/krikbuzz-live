import postgres from 'postgres'
import { postgresConfig } from '@krikbuzz/env'
import {
  deliver,
  nextInnings,
  overs,
  points,
  result,
  type Bucket,
  type Outcome,
  type Score,
} from '@krikbuzz/engine'
export const sql = postgres({
  ...postgresConfig(),
  connect_timeout: 5,
  idle_timeout: 20,
  max: 10,
})
export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message)
  }
}
export async function tick(id: string, outcome: Outcome, interval = 0) {
  return sql.begin(async (tx) => {
    const [match] =
      await tx`select *,clock_timestamp() as scored_at,extract(epoch from(clock_timestamp()-ticked))*1000 as elapsed from matches where id=${id} for update`
    if (!match) throw new HttpError(404, 'Unknown match')
    if (match.elapsed !== null && Number(match.elapsed) < interval) return null
    const old: Score = match.state
    const d = deliver(old, outcome),
      seq = match.seq + 1
    const event = {
      type: 'ball',
      scoredAt: match.scored_at.toISOString(),
      matchId: id,
      seq,
      innings: old.innings,
      over: d.over,
      runs: d.runs,
      outcome,
      isLegal: d.isLegal,
      isWicket: d.isWicket,
      striker: old.striker,
      score: {
        runs: d.state.runs,
        wickets: d.state.wickets,
        overs: overs(d.state.balls),
      },
      state: d.state,
    }
    await tx`insert into deliveries values(${id},${seq},${old.innings},${d.over},${tx.json(event)})`
    await tx`insert into innings(match_id,number,state) values(${id},${old.innings},${tx.json(d.state)}) on conflict(match_id,number) do update set state=excluded.state`
    await tx`insert into overs values(${id},${old.innings},${d.over},${d.runs},${Number(d.isLegal)}) on conflict(match_id,innings,number) do update set runs=overs.runs+excluded.runs,legal=overs.legal+excluded.legal`
    const emit = async (payload: postgres.JSONValue) => {
      await tx`insert into outbox(match_id,event) values(${id},${tx.json(payload)})`
    }
    await emit(event)
    if (d.isWicket) {
      await tx`insert into wicket_notifications(match_id,seq,endpoint)
      select match_id,${seq},endpoint from wicket_subscriptions where match_id=${id}`
    }
    if (d.completeOver) {
      const predictions =
        await tx`update predictions set status='scored' where match_id=${id} and innings=${old.innings} and over_no=${d.over} returning id,bucket`
      for (const p of predictions) {
        const award = points(p.bucket as Bucket, d.overRuns)
        await tx`insert into points values(${p.id},${award})`
        await emit({
          type: 'prediction_result',
          predictionId: p.id,
          points: award,
        })
      }
      await emit({ type: 'leaderboard', matchId: id, seq })
    }
    if (d.completeInnings) {
      await tx`update predictions set status='void' where match_id=${id} and innings=${old.innings} and status='open'`
      await tx`insert into jobs(match_id,seq,kind) values(${id},${seq},'innings_summary')`
      await emit({
        type: 'match_transition',
        innings: old.innings + 1,
        result: result(d.state),
      })
    }
    await tx`update matches set state=${tx.json(d.completeInnings ? nextInnings(d.state) : d.state)},seq=${seq},ticked=clock_timestamp() where id=${id}`
    await tx`insert into jobs(match_id,seq,kind) values(${id},${seq},'commentary')`
    return event
  })
}
