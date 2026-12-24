import { test, expect } from 'bun:test'
const base = process.env.TEST_API_URL ?? 'http://127.0.0.1:4000/api'
const request = (path: string, body?: unknown, token?: string) =>
  fetch(base + path, {
    method: body ? 'POST' : 'GET',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + (token ?? ''),
    },
    body: body ? JSON.stringify(body) : undefined,
  })
test('public score, roles and authenticated prediction contract', async () => {
  expect(await (await request('/health')).json()).toEqual({ status: 'ok' })
  const identity = {
    email: crypto.randomUUID() + '@example.com',
    password: crypto.randomUUID(),
    name: 'Contract fan',
  }
  expect(
    (await request('/auth/signup', { ...identity, role: 'admin' })).status,
  ).toBe(400)
  const signup = await request('/auth/signup', identity)
  expect(signup.status).toBe(200)
  const { token, user } = await signup.json()
  expect(user.role).toBe('fan')
  expect(token).toBeString()
  const login = await request('/auth/login', {
    email: identity.email,
    password: identity.password,
  })
  expect((await login.json()).user).toEqual(user)
  expect(
    (await request('/auth/signup', { credential: 'invalid', ...identity }))
      .status,
  ).toBe(400)
  const otp = await request('/auth/signup', {
    ...identity,
    email: crypto.randomUUID() + '@example.com',
    verification: 'otp',
  })
  expect(otp.status).toBe(202)
  expect((await otp.json()).status).toBe('otp_required')
  const match = (await (await request('/matches')).json()).matches.find(
    (m: any) => m.id === 'demo',
  )
  expect(match.simulated).toBe(true)
  const path = '/matches/demo'
  const prediction = {
    innings: match.state.innings,
    over: Math.floor(match.state.balls / 6) + 1 + Number(match.state.started),
    bucket: '6-10',
  }
  expect((await request(path + '/predictions', prediction)).status).toBe(401)
  expect((await request(path + '/simulate', {}, token)).status).toBe(403)
  if (prediction.over <= 20) {
    expect(
      (await request(path + '/predictions', prediction, token)).status,
    ).toBe(201)
    expect(
      (await request(path + '/predictions', prediction, token)).status,
    ).toBe(409)
  }
  expect((await request(path + '/simulate', {})).status).toBe(401)
  expect((await request(path + '/chat', { text: 'hello' })).status).toBe(401)
  expect((await request(path + '/ask', { question: '' })).status).toBe(400)
  expect(
    (await (await request(path + '/balls?since=0')).json()).balls,
  ).toBeArray()
  expect(
    (await (await request(path + '/leaderboard')).json()).leaderboard,
  ).toBeArray()
})
