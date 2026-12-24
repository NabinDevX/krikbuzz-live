import { sendNotification } from 'web-push'
import { sql } from '@krikbuzz/database'
import { loadServerEnv } from '@krikbuzz/env'
import { createLogger } from '@krikbuzz/logger'

const {
  VAPID_PUBLIC_KEY: publicKey,
  VAPID_PRIVATE_KEY: privateKey,
  VAPID_SUBJECT: subject,
} = loadServerEnv()
const log = createLogger('push')
export async function sendWicketAlerts(send = sendNotification) {
  if (!publicKey || !privateKey || !subject) return
  await sql`delete from wicket_notifications where created_at<now()-interval '2 minutes'`
  // Lease a small batch, then release the connection before contacting push services.
  const rows = await sql`with due as (
 select match_id,seq,endpoint from wicket_notifications where available_at<=now()
 order by created_at limit 20 for update skip locked
 ), leased as (
 update wicket_notifications n set available_at=now()+interval '20 seconds'
 from due where (n.match_id,n.seq,n.endpoint)=(due.match_id,due.seq,due.endpoint)
 returning n.*
 )
 select l.*,s.auth,s.p256dh,d.event from leased l
 join wicket_subscriptions s using(match_id,endpoint)
 join deliveries d using(match_id,seq)`
  await Promise.all(
    rows.map(async (row) => {
      const { endpoint, auth, p256dh, match_id, seq } = row
      const { score, over } = row.event
      try {
        await send(
          { endpoint, keys: { auth, p256dh } },
          JSON.stringify({ matchId: match_id, seq, score, over }),
          {
            vapidDetails: { subject, publicKey, privateKey },
            TTL: 90,
            timeout: 5000,
          },
        )
      } catch (error) {
        const status = (error as { statusCode?: number }).statusCode
        if (status === 404 || status === 410) {
          await sql`delete from wicket_subscriptions where match_id=${match_id} and endpoint=${endpoint} and auth=${auth}`
        } else log.warn({ status, seq }, 'Wicket alert delivery deferred')
        return
      }
      await sql`delete from wicket_notifications where match_id=${match_id} and seq=${seq} and endpoint=${endpoint}`
    }),
  )
}
