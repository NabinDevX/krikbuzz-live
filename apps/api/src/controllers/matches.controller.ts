import type { Request, Response } from 'express'
import { z } from 'zod'
import { HttpError, sql, tick } from '@krikbuzz/database'
import { outcomes, type Score } from '@krikbuzz/engine'
import * as contract from '@krikbuzz/contracts'
import { recordedAnswer } from '../services/answers'
import { classifyQuestion, getProviderUsage, moderate } from '@krikbuzz/ai'
import { limit } from '../services/rate-limit'
import { authenticatedUser } from '../services/auth'
import { serverEnv } from '../runtime'

export async function health(_req: Request, res: Response) {
  res.json({ status: 'ok' })
}

export async function listMatches(_req: Request, res: Response) {
  res.json({
    matches:
      await sql`select m.id,seq,state,h.name as home,a.name as away,true as simulated from matches m join teams h on h.id=m.home join teams a on a.id=m.away order by m.id`,
  })
}

export async function me(req: Request, res: Response) {
  const user = await authenticatedUser(req)
  const predictions =
    await sql`select match_id,innings,over_no,bucket,status,points from predictions p left join points x on x.prediction_id=p.id where user_id=${user.id} order by p.id desc limit 100`
  const [account] =
    await sql`select email_verified,password_hash is not null as has_password from users where id=${user.id}`
  res.json({
    user,
    predictions,
    emailVerified: account?.email_verified,
    hasPassword: account?.has_password,
  })
}

export async function commentary(req: Request, res: Response) {
  const rows =
    await sql`select payload from annotations where match_id=${String(req.params.id)} order by seq desc limit 30`
  res.json({ annotations: rows.map((row) => row.payload) })
}

export async function balls(req: Request, res: Response) {
  const from = contract.since.parse(req.query.since ?? 0)
  const id = String(req.params.id)
  const [match] = await sql`select seq from matches where id=${id}`
  // A full replay can be gigabytes after weeks of simulation. Freeze the upper
  // bound and respect HTTP backpressure without holding an open transaction.
  let cursor = from
  res.type('json')
  while (cursor < match!.seq && !res.destroyed) {
    const rows =
      await sql`select seq,event from deliveries where match_id=${id} and seq>${cursor} and seq<=${match!.seq} order by seq limit 128`
    if (res.destroyed) return
    if (!rows.length || rows[0]!.seq !== cursor + 1)
      throw new HttpError(503, 'Replay unavailable')
    const prefix = cursor === from ? '{"balls":[' : ','
    cursor = rows.at(-1)!.seq
    if (
      !res.write(
        prefix + rows.map((row) => JSON.stringify(row.event)).join(','),
      )
    ) {
      await new Promise<void>((resolve) => {
        const resume = () => {
          res.off('close', resume)
          res.off('drain', resume)
          resolve()
        }
        res.once('close', resume)
        res.once('drain', resume)
      })
    }
  }
  if (!res.destroyed) res.end(cursor === from ? '{"balls":[]}' : ']}')
}

export async function simulate(req: Request, res: Response) {
  if ((await authenticatedUser(req)).role !== 'admin')
    throw new HttpError(403, 'Administrator required')
  const { outcome } = z
    .object({ outcome: z.enum(outcomes).default('dot') })
    .parse(req.body ?? {})
  res.json(await tick(String(req.params.id), outcome))
}

export async function prediction(req: Request, res: Response) {
  const user = await authenticatedUser(req)
  const payload = contract.prediction.parse(req.body)
  const id = String(req.params.id)
  await sql.begin(async (tx) => {
    const [match] =
      await tx`select state from matches where id=${id} for update`
    const state: Score = match!.state
    const next = Math.floor(state.balls / 6) + 1 + Number(state.started)
    if (payload.innings !== state.innings || payload.over !== next)
      throw new HttpError(409, 'Prediction window closed')
    await tx`insert into predictions(user_id,match_id,innings,over_no,bucket) values(${user.id},${id},${payload.innings},${payload.over},${payload.bucket})`
  })
  res.status(201).json(payload)
}

export async function leaderboard(req: Request, res: Response) {
  const rows =
    await sql`select row_number() over(order by sum(x.points) desc,count(*) filter(where x.points=10) desc,u.id) ::int as rank,u.name,sum(x.points)::int as points,count(*)::int as total,count(*) filter(where x.points=10)::int as correct,round(avg((x.points=10)::int)*100,1)::float as accuracy from points x join predictions p on p.id=x.prediction_id join users u on u.id=p.user_id where p.match_id=${String(req.params.id)} group by u.id order by rank`
  res.json({ leaderboard: rows })
}

export async function chatHistory(req: Request, res: Response) {
  res.json({
    messages:
      await sql`select c.id,u.name,c.body as text,c.created_at from chat c join users u on u.id=c.user_id where match_id=${String(req.params.id)} order by c.id desc limit 100`,
  })
}

export async function chat(req: Request, res: Response) {
  const user = await authenticatedUser(req)
  const { text } = contract.chat.parse(req.body)
  const id = String(req.params.id)
  await limit('chat:' + user.id, 10000, 5)
  const decision = await moderate(text).catch(() => {
    throw new HttpError(503, 'Moderation unavailable')
  })
  if (!decision.allowed) throw new HttpError(422, 'Message rejected')
  const event = await sql.begin(async (tx) => {
    const [row] =
      await tx`insert into chat(match_id,user_id,body) values(${id},${user.id},${text}) returning id,created_at`
    const event = {
      type: 'chat',
      text,
      name: user.name,
      id: row!.id,
      created_at: row!.created_at.toISOString(),
    }
    await tx`insert into outbox(match_id,event) values(${id},${tx.json(event)})`
    return event
  })
  res.status(201).json(event)
}

export async function ask(req: Request, res: Response) {
  await limit('ask:' + req.ip, 60000, 20)
  const { question } = contract.ask.parse(req.body)
  const id = String(req.params.id)
  const classification = await classifyQuestion(question).catch(() => {
    throw new HttpError(503, 'Match assistant unavailable')
  })
  const answer = await recordedAnswer(id, question, classification.value)
  if (!answer) throw new HttpError(404, 'Unknown match')
  res.json({ ...answer, provider: classification.provider })
}

export async function aiUsage(req: Request, res: Response) {
  const user = await authenticatedUser(req)
  if (user.role !== 'admin') throw new HttpError(403, 'Administrator required')
  res.json({
    scope: 'api-process',
    resetOnRestart: true,
    requestsPerMinute: {
      gemini: serverEnv.GEMINI_REQUESTS_PER_MINUTE,
      groq: serverEnv.GROQ_REQUESTS_PER_MINUTE,
    },
    providers: getProviderUsage(),
  })
}
