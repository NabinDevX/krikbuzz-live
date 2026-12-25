import { test, expect, afterAll, mock } from 'bun:test'
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose'
import { verifyGoogle } from '../../apps/api/src/services/google'
import { sql, tick } from '../../packages/database/src'
if (process.env.KRIKBUZZ_TEST !== '1') throw Error('Use isolated services')
const { publicKey, privateKey } = await generateKeyPair('RS256')
const keys = createLocalJWKSet({ keys: [await exportJWK(publicKey)] })
const audience = 'local-client'
const subject = crypto.randomUUID()
const email = subject + '@example.com'
function credential(aud = audience, verified = true, sub = subject) {
  return new SignJWT({ email, email_verified: verified, name: 'Test fan' })
    .setProtectedHeader({ alg: 'RS256' })
    .setIssuer('https://accounts.google.com')
    .setSubject(sub)
    .setAudience(aud)
    .setIssuedAt()
    .setExpirationTime('2m')
    .sign(privateKey)
}
const verify = verifyGoogle
mock.module('../../apps/api/src/services/google', () => ({
  verifyGoogle: (token: string) => verify(token, audience, keys),
}))
process.env.API_PORT = '0'
process.env.VAPID_PUBLIC_KEY = 'test-public'
process.env.VAPID_PRIVATE_KEY = 'test-private'
process.env.VAPID_SUBJECT = 'mailto:test@example.com'
process.env.OWNER_EMAIL = 'owner@example.test'
process.env.BREVO_SENDER_EMAIL = 'krikbuzz@example.test'
const { hmac } = await import('../../apps/api/src/services/auth')
const { sendWicketAlerts } = await import('../../apps/worker/src/push')
const { server, shutdown } = await import('../../apps/api/src/index')
const { emailProvider, redis } = await import('../../apps/api/src/runtime')
let otp = ''
const sentEmails: { subject: string; html: string; text: string }[] = []
emailProvider.send = async (msg) => {
  sentEmails.push({ subject: msg.subject, html: msg.html, text: msg.text })
  if (msg.subject === 'Your Krikbuzz Live verification code')
    otp = msg.text.match(/\b\d{6}\b/)![0]!
}
afterAll(shutdown)
if (!server.listening)
  await new Promise((resolve) => server.once('listening', resolve))
const address = server.address()
if (!address || typeof address === 'string') throw Error('Expected TCP socket')
const base = 'http://127.0.0.1:' + address.port + '/api/'
async function post(path: string, data: unknown, token?: string) {
  return fetch(base + path, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: 'Bearer ' + token } : {}),
    },
    body: JSON.stringify(data),
  })
}
test('both endpoints verify Google credentials and preserve subject identity', async () => {
  const body = { provider: 'google', credential: await credential() }
  const account = await (await post('auth/signup', body)).json()
  expect(account.user.role).toBe('fan')
  const login = await (await post('auth/login', body)).json()
  expect(login.user).toEqual(account.user)
  expect((await post('matches/demo/simulate', {}, login.token)).status).toBe(
    403,
  )
  for (const invalid of [
    await credential('wrong'),
    await credential(audience, false),
    'invalid',
  ]) {
    expect((await post('auth/login', { credential: invalid })).status).toBe(401)
  }
  expect(
    (
      await post('auth/signup', {
        credential: await credential(audience, true, crypto.randomUUID()),
      })
    ).status,
  ).toBe(409)
  expect(
    (await post('auth/login', { email, password: 'anything' })).status,
  ).toBe(401)
})
test('optional OTP and pre-registration OTP both verify the correct account', async () => {
  for (const immediate of [true, false]) {
    const email = crypto.randomUUID() + '@example.com'
    const data = {
      email,
      name: 'Fan',
      password: crypto.randomUUID(),
      ...(immediate ? {} : { verification: 'otp' }),
    }
    const first = await (await post('auth/signup', data)).json()
    if (immediate)
      expect(
        (await post('auth/signup/resend', { email }, first.token)).status,
      ).toBe(200)
    else expect(first.status).toBe('otp_required')
    const verified = await (
      await post('auth/signup/verify', { email, otp }, first.token)
    ).json()
    expect(verified.user.role).toBe('fan')
    if (immediate) expect(verified.user.id).toBe(first.user.id)
    expect(
      (
        await sql`select email_verified from users where id=${verified.user.id}`
      )[0]!.email_verified,
    ).toBe(true)
  }
})
test('a rejected administrator can reapply with the same email', async () => {
  const email = crypto.randomUUID() + '@example.com'
  const credentials = {
    name: 'Test admin',
    email,
    password: crypto.randomUUID(),
  }

  expect((await post('auth/admin/request', credentials)).status).toBe(202)
  expect((await post('auth/admin/request/verify', { email, otp })).status).toBe(
    202,
  )

  const initialApproval = sentEmails.at(-1)!
  const token = initialApproval.html.match(
    /\/admin\/decision\/([a-f0-9]+)/,
  )?.[1]
  if (!token) throw Error('Expected owner approval token in email')
  expect(
    (
      await post(`auth/admin/decision/${token}`, {
        decision: 'reject',
        confirmed: true,
      })
    ).status,
  ).toBe(200)

  const rejection = sentEmails.at(-1)!
  expect(rejection.html).toContain('/admin/request')
  expect(rejection.text).toContain('same email address')

  expect((await post('auth/admin/request', credentials)).status).toBe(429)
  await redis.del(`krikbuzz:otp:resend:admin:${hmac(email)}`)
  expect((await post('auth/admin/request', credentials)).status).toBe(202)
  expect((await post('auth/admin/request/verify', { email, otp })).status).toBe(
    202,
  )
  expect(
    (
      await sql`select status from administrator_requests where normalized_email=${email}`
    )[0]!.status,
  ).toBe('pending')
  expect(
    (await sql`select id from users where normalized_email=${email}`).length,
  ).toBe(0)
})
test('a wicket queues a notification only for its subscribed match', async () => {
  const id = 'push-' + crypto.randomUUID()
  await sql`insert into matches(id,home,away,state) select ${id},home,away,state from matches where id='demo'`
  const route = 'matches/' + id + '/push'
  const subscription = {
    endpoint: 'https://fcm.googleapis.com/test',
    keys: { auth: 'a'.repeat(22), p256dh: 'b'.repeat(87) },
  }
  expect(
    (
      await post(route, {
        ...subscription,
        endpoint: 'https://example.com/test',
      })
    ).status,
  ).toBe(400)
  expect((await post(route, subscription)).status).toBe(204)
  await tick(id, 'dot')
  await tick(id, 'wicket')
  expect(
    (await sql`select seq from wicket_notifications where match_id=${id}`).map(
      (row) => row.seq,
    ),
  ).toEqual([2])
  const messages: unknown[] = []
  await sendWicketAlerts(async (_, payload) => {
    messages.push(JSON.parse(String(payload)))
    return { statusCode: 201, body: '', headers: {} }
  })
  expect(messages).toMatchObject([{ matchId: id, seq: 2 }])
  await tick(id, 'wicket')
  expect(
    (
      await fetch(base + route, {
        method: 'DELETE',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(subscription),
      })
    ).status,
  ).toBe(204)
  expect(
    await sql`select seq from wicket_notifications where match_id=${id}`,
  ).toHaveLength(0)
})

async function requestPasswordCode(email: string, token?: string) {
  otp = ''
  expect((await post('auth/password/request', { email }, token)).status).toBe(
    202,
  )
  for (let i = 0; i < 100 && !otp; i++) await Bun.sleep(10)
  expect(otp).toMatch(/^\d{6}$/)
  return otp
}
test('password recovery consumes the code once and revokes old sessions', async () => {
  const email = crypto.randomUUID() + '@example.com'
  const original = { email, password: crypto.randomUUID(), name: 'Fan' }
  const { token } = await (await post('auth/signup', original)).json()
  const me = (t: string) =>
    fetch(base + 'me', { headers: { authorization: 'Bearer ' + t } })
  const body = {
    email,
    otp: await requestPasswordCode(email),
    password: crypto.randomUUID(),
  }
  expect(
    (
      await post('auth/password/reset', {
        ...body,
        otp: body.otp === '000000' ? '111111' : '000000',
      })
    ).status,
  ).toBe(422)
  expect((await post('auth/password/reset', body)).status).toBe(204)
  expect((await post('auth/password/reset', body)).status).toBe(410)
  expect((await me(token)).status).toBe(401)
  expect(
    (await post('auth/login', { email, password: original.password })).status,
  ).toBe(401)
  const login = await (
    await post('auth/login', { email, password: body.password })
  ).json()
  expect((await me(login.token)).status).toBe(200)
  const password = crypto.randomUUID()
  expect(
    (
      await post(
        'auth/password/change',
        { password, currentPassword: 'wrong' },
        login.token,
      )
    ).status,
  ).toBe(422)
  expect(
    (
      await post(
        'auth/password/change',
        { password, currentPassword: body.password },
        login.token,
      )
    ).status,
  ).toBe(204)
  expect((await me(login.token)).status).toBe(401)
  expect((await post('auth/login', { email, password })).status).toBe(200)
})

test('Google users can add a password with email verification and keep Google login', async () => {
  const google = { credential: await credential() }
  const { token, user } = await (await post('auth/login', google)).json()
  const password = crypto.randomUUID()
  const code = await requestPasswordCode(email, token)
  expect(
    (await post('auth/password/reset', { email, password, otp: code }, token))
      .status,
  ).toBe(204)
  for (const body of [google, { email, password }]) {
    const next = await (await post('auth/login', body)).json()
    expect(next.user).toEqual(user)
    expect(
      (
        await fetch(base + 'me', {
          headers: { authorization: 'Bearer ' + next.token },
        })
      ).status,
    ).toBe(200)
  }
})

test('prediction lock includes extras, scores once, and HTTP replay spans batches', async () => {
  const id = 'over-' + crypto.randomUUID()
  const { startInnings } = await import('../../packages/engine/src')
  await sql`insert into matches(id,home,away,state) select ${id},home,away,${sql.json(startInnings())} from matches where id='demo'`
  const path = 'matches/' + id
  const predict = { innings: 1, over: 1, bucket: '6-10' }
  const fan = async () =>
    (
      await post('auth/signup', {
        name: 'Fan',
        email: crypto.randomUUID() + '@example.com',
        password: crypto.randomUUID(),
      })
    ).json()
  const first = await fan(),
    second = await fan()
  const attempts = await Promise.all(
    [1, 2].map(() => post(path + '/predictions', predict, first.token)),
  )
  expect(attempts.map((r) => r.status).sort()).toEqual([201, 409])
  await tick(id, 'wide')
  expect(
    (await post(path + '/predictions', predict, second.token)).status,
  ).toBe(409)
  for (let i = 0; i < 6; i++) await tick(id, 'single')
  const board = await (await fetch(base + path + '/leaderboard')).json()
  expect(board.leaderboard).toMatchObject([{ total: 1, points: 10 }])
  for (let i = 0; i < 125; i++) await tick(id, 'dot')
  const { balls } = await (await fetch(base + path + '/balls?since=2')).json()
  expect(balls.map((e: { seq: number }) => e.seq)).toEqual(
    Array.from({ length: 130 }, (_, i) => i + 3),
  )
}, 15000)
