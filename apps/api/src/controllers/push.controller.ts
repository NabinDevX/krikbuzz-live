import type { Request, Response } from 'express'
import { z } from 'zod'
import { HttpError, sql } from '@krikbuzz/database'
import { serverEnv } from '../runtime'
import { limit } from '../services/rate-limit'

const publicKey =
  serverEnv.VAPID_PRIVATE_KEY && serverEnv.VAPID_SUBJECT
    ? serverEnv.VAPID_PUBLIC_KEY
    : null
// The worker sends to these URLs. Only browser vendor push services are allowed.
const endpointSchema = z
  .url({ protocol: /^https$/ })
  .max(2048)
  .refine((value) => {
    if (!URL.canParse(value)) return false
    const url = new URL(value)
    const hosts = [
      'fcm.googleapis.com',
      'updates.push.services.mozilla.com',
      'web.push.apple.com',
    ]
    return (
      !url.username &&
      !url.password &&
      !url.port &&
      (hosts.includes(url.hostname) ||
        url.hostname.endsWith('.notify.windows.com'))
    )
  })
const subscription = z.object({
  endpoint: endpointSchema,
  keys: z.object({
    auth: z.string().regex(/^[\w-]{22}$/),
    p256dh: z.string().regex(/^[\w-]{87}$/),
  }),
})
export function pushConfig(_req: Request, res: Response) {
  res.json({ publicKey: publicKey || null })
}
export async function subscribe(req: Request, res: Response) {
  if (!publicKey)
    throw new HttpError(503, 'Background notifications are unavailable')
  await limit('push:' + req.ip, 60000, 30)
  const { endpoint, keys } = subscription.parse(req.body)
  await sql`insert into wicket_subscriptions(match_id,endpoint,auth,p256dh) values(${String(req.params.id)},${endpoint},${keys.auth},${keys.p256dh})
 on conflict(match_id,endpoint) do update set auth=excluded.auth,p256dh=excluded.p256dh`
  res.sendStatus(204)
}
export async function unsubscribe(req: Request, res: Response) {
  const { endpoint, keys } = subscription.parse(req.body)
  await sql`delete from wicket_subscriptions where match_id=${String(req.params.id)} and endpoint=${endpoint} and auth=${keys.auth}`
  res.sendStatus(204)
}
