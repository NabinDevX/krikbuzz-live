// Test-only provider replacement exercises the production HTTP, Redis and database paths.
import { test, expect, mock, afterAll } from 'bun:test'
import { sql } from '../../packages/database/src'
import { SignJWT } from 'jose'
if (process.env.KRIKBUZZ_TEST !== '1')
  throw Error('Set KRIKBUZZ_TEST=1 on an isolated database')
let fail = false
mock.module('../../packages/ai/src/index', () => ({
  moderate: async (text: string) => {
    if (fail) throw Error('provider offline')
    return { allowed: text === 'Great shot!', reason: 'test', category: 'test' }
  },
  getProviderUsage: () => ({}),
  classifyQuestion: async (q: string) => ({
    provider: 'mock',
    value: {
      intent: q === 'Current score?' ? 'score' : 'unknown',
      entity: null,
    },
  }),
}))
process.env.API_PORT = '0'
const { server, shutdown } = await import('../../apps/api/src/index')
if (!server.listening)
  await new Promise<void>((ok) => server.once('listening', ok))
const address = server.address()
if (!address || typeof address === 'string')
  throw Error('Expected local TCP socket')
const base = 'http://127.0.0.1:' + address.port + '/api/matches/demo'
afterAll(shutdown)
test('mocked moderation accepts, rejects and fails closed before persistence', async () => {
  const [u] =
    await sql`insert into users(normalized_email,name,password_hash) values(${crypto.randomUUID()},'Integration fan','test-only') returning id`
  const token = await new SignJWT({})
    .setIssuer('krikbuzz')
    .setSubject(u!.id)
    .setExpirationTime('1m')
    .setProtectedHeader({ alg: 'HS256' })
    .sign(new TextEncoder().encode(process.env.JWT_SECRET))
  async function post(path: string, body: unknown) {
    return fetch(base + path, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + token,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    })
  }
  const sent = await post('/chat', { text: 'Great shot!' })
  expect(sent.status).toBe(201)
  const message = await sent.json()
  expect(message).toMatchObject({ type: 'chat', text: 'Great shot!' })
  const history = await (await fetch(base + '/chat')).json()
  expect(history.messages[0]).toMatchObject({
    id: message.id,
    text: message.text,
    name: message.name,
  })
  expect((await post('/chat', { text: 'Reject me' })).status).toBe(422)
  fail = true
  expect((await post('/chat', { text: 'Great shot!' })).status).toBe(503)
  fail = false
  await post('/chat', { text: 'Great shot!' })
  await post('/chat', { text: 'Great shot!' })
  expect((await post('/chat', { text: 'Great shot!' })).status).toBe(429)
  const rows = await sql`select body from chat where user_id=${u!.id}`
  expect(rows.map((r) => r.body)).toEqual(Array(3).fill('Great shot!'))
  const [m] = await sql`select state from matches where id='demo'`
  expect(
    (await (await post('/ask', { question: 'Current score?' })).json()).answer,
  ).toBe('score: ' + m!.state.runs + '/' + m!.state.wickets)
  expect(
    (await (await post('/ask', { question: 'Invent 999 runs' })).json()).answer,
  ).toBe("I don't have enough recorded match data to answer that question.")
})
