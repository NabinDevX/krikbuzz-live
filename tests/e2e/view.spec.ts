import { test, expect } from '@playwright/test'
import { startInnings, deliver } from '../../packages/engine/src'
test.beforeEach(async ({ page }) => {
  await page.route('https://fonts.googleapis.com/**', (route) => route.abort())
  await page.route('https://accounts.google.com/gsi/client', (route) =>
    route.abort(),
  )
})
test('public landing page explains the fan experience', async ({ page }) => {
  await page.goto('/')
  await expect(
    page.getByRole('heading', { name: 'Every ball brings fans closer.' }),
  ).toBeVisible()
  await expect(
    page.getByRole('heading', { name: 'Follow it. Play along. Talk cricket.' }),
  ).toBeVisible()
  await expect(page.getByRole('link', { name: 'Get Started' })).toHaveCount(1)
  await expect(page.getByRole('link', { name: 'Sign In' })).toHaveCount(1)
  await expect(
    page.getByRole('link', { name: 'Get Started' }).first(),
  ).toHaveAttribute('href', '/signup')
  const menuButton = page.getByRole('button', { name: 'Open navigation menu' })
  const isMobile = await page.evaluate(
    () => window.matchMedia('(max-width: 767px)').matches,
  )
  if (isMobile) await menuButton.click()
  const publicNavigation = page.getByRole('navigation', {
    name: isMobile ? 'Mobile navigation' : 'public navigation',
  })
  await expect(publicNavigation.getByText('Features')).toBeVisible()
  await expect(publicNavigation.getByText('How It Works')).toBeVisible()
  await expect(publicNavigation.getByText('About')).toBeVisible()
  await expect(publicNavigation.getByText('Matches')).toHaveCount(0)
  await expect(publicNavigation.getByText('Admin Access')).toHaveCount(0)
  await expect(
    page.getByRole('banner').getByRole('link', { name: 'Sign In' }).first(),
  ).toHaveAttribute('href', '/login')
})

test('auth pages switch modes below the form without header duplicates', async ({
  page,
}) => {
  await page.goto('/login')

  const header = page.getByRole('banner')
  await expect(header.getByRole('link', { name: 'Sign In' })).toHaveCount(0)
  await expect(header.getByRole('link', { name: 'Get Started' })).toHaveCount(0)
  await expect(
    page.getByRole('group', { name: 'Choose account type' }),
  ).toBeVisible()
  await expect(page.getByRole('link', { name: 'Create one' })).toBeVisible()
  await expect(
    page.getByRole('button', { name: 'Sign in', exact: true }),
  ).toBeVisible()

  await page.getByRole('link', { name: 'Create one' }).click()
  await expect(page).toHaveURL(/\/signup$/)
  await expect(
    page.getByRole('link', { name: 'Sign in', exact: true }),
  ).toBeVisible()
  await expect(
    page.getByRole('button', { name: 'Create account', exact: true }),
  ).toBeVisible()
})

test('administrator request route uses public navigation when signed out', async ({
  page,
}) => {
  await page.goto('/admin/request')

  await expect(
    page.getByRole('heading', {
      name: 'Administrator Access',
      exact: true,
    }),
  ).toBeVisible()
  const menuButton = page.getByRole('button', {
    name: 'Open navigation menu',
  })
  const isMobile = await page.evaluate(
    () => window.matchMedia('(max-width: 767px)').matches,
  )
  if (isMobile) await menuButton.click()
  const publicNavigation = page.getByRole('navigation', {
    name: isMobile ? 'Mobile navigation' : 'public navigation',
  })
  await expect(publicNavigation).toBeVisible()
  await expect(publicNavigation.getByText('Matches')).toHaveCount(0)
  await expect(publicNavigation.getByText('Admin Access')).toHaveCount(0)
})

test('email approval fallback asks for confirmation before deciding', async ({
  page,
}) => {
  let submittedDecision: string | undefined
  await page.route('**/api/auth/admin/decision/signed-token', async (route) => {
    if (route.request().method() === 'GET') {
      await route.fulfill({
        json: {
          status: 'pending',
          name: 'Owner review applicant',
          email: 'applicant@example.test',
        },
      })
      return
    }

    submittedDecision = route.request().postDataJSON().decision
    await route.fulfill({
      json: {
        status: submittedDecision === 'accept' ? 'approved' : 'rejected',
      },
    })
  })

  await page.goto('/admin/decision/signed-token?decision=accept')

  await expect(page.getByText('Owner review applicant')).toBeVisible()
  await expect(page.getByText('applicant@example.test')).toBeVisible()
  await expect(
    page.getByRole('button', { name: 'Confirm approval' }),
  ).toBeVisible()
  expect(submittedDecision).toBeUndefined()

  await page.getByRole('button', { name: 'Confirm approval' }).click()
  await expect(
    page.getByRole('heading', { name: 'Request Approved' }),
  ).toBeVisible()
  expect(submittedDecision).toBe('accept')
})

test('protected fan home sends signed-out visitors to sign in', async ({
  page,
}) => {
  await page.goto('/fan/')

  await expect(page).toHaveURL(/\/login$/)
  const menuButton = page.getByRole('button', {
    name: 'Open navigation menu',
  })
  const isMobile = await page.evaluate(
    () => window.matchMedia('(max-width: 767px)').matches,
  )
  if (isMobile) await menuButton.click()
  await expect(
    page.getByRole('navigation', {
      name: isMobile ? 'Mobile navigation' : 'public navigation',
    }),
  ).toBeVisible()
})

test('protected routes require authentication on direct navigation', async ({
  page,
}) => {
  const protectedPaths = [
    '/fan/',
    '/admin',
    '/account',
    '/set-password',
    '/change-password',
    '/matches/demo/predictions',
    '/matches/demo/leaderboard',
    '/matches/demo/chat',
  ]
  for (const path of protectedPaths) {
    await page.goto(path)
    await expect(page).toHaveURL(/\/login$/)
  }
})

test('fan-only match routes reject admins', async ({ page }) => {
  const admin = { id: 'route-guard-admin', name: 'Route Guard', role: 'admin' }
  await page.addInitScript((user) => {
    localStorage.setItem(
      'krikbuzz-live-session',
      JSON.stringify({
        state: { ...user, token: 'route-guard-token' },
        version: 0,
      }),
    )
  }, admin)
  await page.route('**/api/me', (route) =>
    route.fulfill({ json: { user: admin, predictions: [] } }),
  )

  for (const tab of ['predictions', 'leaderboard', 'chat']) {
    await page.goto(`/matches/demo/${tab}`)
    await expect(page).toHaveURL(/\/unauthorized$/)
  }
})

test('fan home hides stale cached deliveries while reconnecting', async ({
  page,
}) => {
  const user = { id: 'cached-home-fan', name: 'Cached fan', role: 'fan' }
  const cachedState = deliver(startInnings(), 'four').state
  await page.addInitScript(
    ({ user, cachedState }) => {
      localStorage.setItem(
        'krikbuzz-live-session',
        JSON.stringify({
          state: { ...user, token: 'cached-home-token' },
          version: 0,
        }),
      )
      localStorage.setItem(
        'krikbuzz-offline-balls:demo',
        JSON.stringify([
          {
            type: 'ball',
            matchId: 'demo',
            seq: 5,
            innings: 1,
            over: 0,
            runs: 4,
            outcome: 'four',
            isLegal: true,
            isWicket: false,
            striker: 0,
            score: { runs: 4, wickets: 0, overs: '0.1' },
            state: cachedState,
          },
        ]),
      )
    },
    { user, cachedState },
  )
  await page.route('**/api/me', (route) =>
    route.fulfill({ json: { user, predictions: [] } }),
  )
  await page.route('**/api/matches', (route) =>
    route.fulfill({
      json: {
        matches: [
          {
            id: 'demo',
            seq: 12,
            state: { ...startInnings(), runs: 10, balls: 4 },
            home: 'Coastal XI',
            away: 'Hill XI',
            simulated: true,
          },
        ],
      },
    }),
  )
  await page.route('**/api/matches/demo/leaderboard', (route) =>
    route.fulfill({ json: { leaderboard: [] } }),
  )
  await page.routeWebSocket(/\/ws\?/, () => {})

  await page.goto('/fan/')
  await expect(
    page.getByRole('heading', { name: 'Coastal XI vs Hill XI' }),
  ).toBeVisible()
  await expect(page.getByText(/Reconnecting/).first()).toBeVisible()
  await expect(page.getByText(/Showing saved snapshot/)).toHaveCount(0)
  await expect(page.getByText('Cached', { exact: true })).toHaveCount(0)
  await expect(page.getByText('Recent Deliveries')).toBeVisible()
  await expect(page.getByText('Awaiting feed')).toBeVisible()
})

test('authentication role selector defaults to fan and preserves server role', async ({
  page,
}) => {
  const fanUser = { id: 'fan-intent-test', name: 'Fan account', role: 'fan' }
  await page.route('**/api/auth/login', (route) =>
    route.fulfill({ json: { token: 'fan-intent-token', user: fanUser } }),
  )
  await page.route('**/api/me', (route) =>
    route.fulfill({ json: { user: fanUser, predictions: [] } }),
  )
  await page.route('**/api/matches', (route) =>
    route.fulfill({ json: { matches: [] } }),
  )
  await page.route('**/api/matches/demo/leaderboard', (route) =>
    route.fulfill({ json: { leaderboard: [] } }),
  )

  await page.goto('/login')
  await expect(page.getByRole('button', { name: 'fan' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await page.getByRole('button', { name: 'admin' }).click()
  await expect(
    page.getByRole('heading', { name: 'Admin sign in' }),
  ).toBeVisible()
  await page.getByLabel('Email').fill('fan@example.test')
  await page.locator('input[name="password"]').fill('test-password')
  await page.getByRole('button', { name: 'Sign in' }).click()

  await expect(page).toHaveURL(/\/fan\/?$/)
})

test('admin signup selection keeps owner approval workflow', async ({
  page,
}) => {
  await page.goto('/signup?intent=admin')

  await expect(
    page.getByText(
      'Administrator access requires approval from the project owner.',
    ),
  ).toBeVisible()
  await expect(
    page.getByRole('link', { name: 'Request Admin Access' }),
  ).toHaveAttribute('href', '/admin/request')
  await expect(
    page.getByRole('link', { name: 'Request Admin Access' }),
  ).toHaveCount(1)
  await expect(
    page.getByRole('link', { name: 'Sign in', exact: true }),
  ).toHaveAttribute('href', '/login?intent=admin')
})

test('restored navigation waits for the server role before rendering', async ({
  page,
}) => {
  const adminUser = {
    id: 'restore-admin',
    name: 'Verified admin',
    role: 'admin',
  }
  let releaseMeResponse = () => {}
  let notifyMeStarted = () => {}
  const meResponseGate = new Promise<void>((resolve) => {
    releaseMeResponse = resolve
  })
  const meStarted = new Promise<void>((resolve) => {
    notifyMeStarted = resolve
  })

  await page.addInitScript(() => {
    localStorage.setItem(
      'krikbuzz-live-session',
      JSON.stringify({
        state: {
          token: 'restored-session-token',
          id: 'restore-admin',
          name: 'Cached fan role',
          role: 'fan',
        },
        version: 0,
      }),
    )
  })
  await page.route('**/api/me', async (route) => {
    notifyMeStarted()
    await meResponseGate
    await route.fulfill({
      json: { user: adminUser, predictions: [] },
    })
  })
  await page.route('**/api/matches', (route) =>
    route.fulfill({ json: { matches: [] } }),
  )

  await page.goto('/admin')
  await meStarted
  await expect(page.getByLabel('Restoring session')).toBeVisible()
  await expect(page.getByRole('navigation')).toHaveCount(0)

  releaseMeResponse()

  await expect(page).toHaveURL(/\/admin$/)
  await expect(
    page.getByRole('heading', { name: 'Admin Console' }),
  ).toBeVisible()
})

test('open simulated match', async ({ page }) => {
  await page.goto('/')
  await page.locator('a[href="/matches/demo"]').click()
  await expect(page).toHaveURL(/\/matches\/demo$/)
  await expect(
    page.getByRole('heading', { name: 'Coastal XI vs Hill XI' }),
  ).toBeVisible()
  await expect(
    page.getByText(/SIMULATED · (Connected|Reconnecting)/),
  ).toBeVisible()
  const batting = page.getByRole('table').first()
  for (const name of [/^4s$/i, /^6s$/i, /^SR$/i]) {
    await expect(batting.getByRole('columnheader', { name })).toBeVisible()
  }
  expect(
    await batting.evaluate(
      (table) => table.scrollWidth <= table.parentElement!.clientWidth,
    ),
  ).toBe(true)
})

test('fan match page keeps feature tabs inside the match and pauses when hidden', async ({
  page,
}) => {
  const fanUser = { id: 'match-nav-fan', name: 'Match fan', role: 'fan' }
  await page.addInitScript((user) => {
    localStorage.setItem(
      'krikbuzz-live-session',
      JSON.stringify({
        state: { ...user, token: 'match-nav-token' },
        version: 0,
      }),
    )
  }, fanUser)
  await page.route('**/api/me', (route) =>
    route.fulfill({ json: { user: fanUser, predictions: [] } }),
  )
  await page.route('**/api/matches', (route) =>
    route.fulfill({
      json: {
        matches: [
          {
            id: 'demo',
            seq: 0,
            state: startInnings(),
            home: 'Coastal XI',
            away: 'Hill XI',
            simulated: true,
          },
        ],
      },
    }),
  )
  await page.route('**/api/matches/demo/leaderboard', (route) =>
    route.fulfill({ json: { leaderboard: [] } }),
  )
  await page.route('**/api/matches/demo/commentary', (route) =>
    route.fulfill({ json: { annotations: [] } }),
  )

  let connections = 0
  await page.routeWebSocket(/\/ws\?/, (socket) => {
    connections += 1
    if (connections === 1) {
      socket.send(JSON.stringify({ type: 'caught_up', seq: 0 }))
      return
    }
    const state = deliver(startInnings(), 'single').state
    socket.send(
      JSON.stringify({
        type: 'ball',
        matchId: 'demo',
        seq: 1,
        innings: 1,
        over: 0,
        runs: 1,
        outcome: 'single',
        isLegal: true,
        isWicket: false,
        striker: 0,
        score: { runs: 1, wickets: 0, overs: '0.1' },
        state,
      }),
    )
    socket.send(JSON.stringify({ type: 'caught_up', seq: 1 }))
  })

  await page.goto('/matches/demo')
  const fanNavigation = page.getByRole('navigation', {
    name: 'fan navigation',
  })
  const isMobile = await page.evaluate(
    () => window.matchMedia('(max-width: 1023px)').matches,
  )
  await expect(fanNavigation.getByRole('link')).toHaveCount(isMobile ? 0 : 1)
  for (const name of ['Leaderboard', 'Fan Chat', 'Ask the Match']) {
    await expect(fanNavigation.getByRole('link', { name })).toHaveCount(0)
  }
  const matchSections = page.getByRole('navigation', {
    name: 'Match sections',
  })
  await expect(
    matchSections.getByRole('link', { name: 'Fan Chat' }),
  ).toBeVisible()
  await expect(
    matchSections.getByRole('link', { name: 'Ask the Match' }),
  ).toBeVisible()
  await expect.poll(() => connections).toBe(1)
  await expect(page.getByText('SIMULATED · Connected')).toBeVisible()

  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      value: 'hidden',
    })
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await page.waitForTimeout(350)
  expect(connections).toBe(1)

  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      value: 'visible',
    })
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await expect.poll(() => connections).toBe(2)
  await expect(page.getByText('1/0', { exact: true })).toBeVisible()
  await expect(page.getByText('SIMULATED · Connected')).toBeVisible()
})

test('chat and Ask Match submit to their scoped API endpoints', async ({
  page,
}) => {
  const fanUser = {
    id: 'conversation-fan',
    name: 'Conversation fan',
    role: 'fan',
  }
  let postedChat:
    { text: string; authorization: string | undefined } | undefined
  let chatPostCount = 0
  let askCount = 0
  await page.addInitScript((user) => {
    localStorage.setItem(
      'krikbuzz-live-session',
      JSON.stringify({
        state: { ...user, token: 'conversation-token' },
        version: 0,
      }),
    )
  }, fanUser)
  await page.route('**/api/me', (route) =>
    route.fulfill({ json: { user: fanUser, predictions: [] } }),
  )
  await page.route('**/api/matches', (route) =>
    route.fulfill({
      json: {
        matches: [
          {
            id: 'demo',
            seq: 0,
            state: startInnings(),
            home: 'Coastal XI',
            away: 'Hill XI',
            simulated: true,
          },
        ],
      },
    }),
  )
  await page.route('**/api/matches/demo/leaderboard', (route) =>
    route.fulfill({ json: { leaderboard: [] } }),
  )
  await page.route('**/api/matches/demo/commentary', (route) =>
    route.fulfill({ json: { annotations: [] } }),
  )
  await page.route('**/api/matches/demo/chat', async (route) => {
    if (route.request().method() === 'POST') {
      chatPostCount += 1
      postedChat = {
        text: route.request().postDataJSON().text,
        authorization: route.request().headers().authorization,
      }
      if (chatPostCount > 1) {
        await route.fulfill({
          status: 503,
          json: { error: 'Moderation unavailable' },
        })
        return
      }
      await route.fulfill({
        status: 201,
        json: {
          id: 'chat-1',
          name: fanUser.name,
          text: postedChat.text,
          created_at: new Date().toISOString(),
        },
      })
      return
    }
    await route.fulfill({
      json: {
        messages: postedChat
          ? [
              {
                id: 'chat-1',
                name: fanUser.name,
                text: postedChat.text,
                created_at: new Date().toISOString(),
              },
            ]
          : [],
      },
    })
  })
  await page.route('**/api/matches/demo/ask', (route) => {
    askCount += 1
    return route.fulfill(
      askCount === 1
        ? {
            json: {
              answer: 'score: 0/0',
              seq: 0,
              provider: 'test',
            },
          }
        : {
            status: 503,
            json: { error: 'Match assistant unavailable' },
          },
    )
  })
  await page.routeWebSocket(/\/ws\?/, (socket) => {
    socket.send(JSON.stringify({ type: 'caught_up', seq: 0 }))
  })

  await page.goto('/matches/demo/chat')
  await page.getByLabel('Chat message').fill('Great cover drive!')
  await page.locator('form').getByRole('button').click()
  await expect(page.getByText('Great cover drive!')).toBeVisible()
  expect(postedChat).toEqual({
    text: 'Great cover drive!',
    authorization: 'Bearer conversation-token',
  })
  await page.getByLabel('Chat message').fill('Still here')
  await page.locator('form').getByRole('button').click()
  await expect(
    page.getByRole('status').filter({ hasText: /server-side AI provider/ }),
  ).toBeVisible()

  await page.goto('/matches/demo/ask')
  await page
    .getByLabel('Ask a question about this match')
    .fill('What is the current score?')
  await page.getByRole('button', { name: 'Ask', exact: true }).click()
  await expect(page.getByText('score: 0/0')).toBeVisible()
  await page
    .getByLabel('Ask a question about this match')
    .fill('What will happen next in this match?')
  await page.getByRole('button', { name: 'Ask', exact: true }).click()
  await expect(
    page.getByRole('alert').filter({ hasText: /server-side AI providers/ }),
  ).toBeVisible()
})

test('removed profile and matches aliases show the not-found page', async ({
  page,
}) => {
  for (const path of ['/profile', '/matches']) {
    await page.goto(path)
    await expect(page).toHaveURL(new RegExp(`${path.replace('/', '\\/')}$`))
    await expect(
      page.getByRole('heading', { name: 'Page not found' }),
    ).toBeVisible()
  }
})
test('fan creates account and signs in again', async ({ page }) => {
  const user = { id: 'fan-test', name: 'Test supporter', role: 'fan' }
  const authResponse = { token: 'fan-test-token', user }
  await page.route('**/api/auth/signup', (route) =>
    route.fulfill({ json: authResponse }),
  )
  await page.route('**/api/auth/login', (route) =>
    route.fulfill({ json: authResponse }),
  )
  await page.route('**/api/me', (route) =>
    route.fulfill({ json: { user, predictions: [] } }),
  )
  await page.route('**/api/matches', (route) =>
    route.fulfill({
      json: {
        matches: [
          {
            id: 'demo',
            seq: 0,
            state: startInnings(),
            home: 'Coastal XI',
            away: 'Hill XI',
            simulated: true,
          },
        ],
      },
    }),
  )
  await page.route('**/api/matches/demo/leaderboard', (route) =>
    route.fulfill({ json: { leaderboard: [] } }),
  )
  await page.route('**/api/matches/demo/commentary', (route) =>
    route.fulfill({ json: { annotations: [] } }),
  )
  await page.route('**/api/matches/demo/chat', (route) =>
    route.fulfill({ json: { messages: [] } }),
  )
  await page.routeWebSocket(/\/ws\?/, (socket) => {
    socket.send(JSON.stringify({ type: 'caught_up', seq: 0 }))
  })

  await page.goto('/signup')
  await page.getByLabel('Full name', { exact: true }).fill('Test supporter')
  await page.getByLabel('Email').fill('fan@example.test')
  await page.locator('input[name="password"]').fill('test-password')
  await page.locator('input[name="confirmPassword"]').fill('test-password')
  const signupResponse = page.waitForResponse(
    (response) => response.url().endsWith('/api/auth/signup'),
    { timeout: 5000 },
  )
  await page.getByRole('button', { name: 'Create account' }).click()
  await signupResponse
  await expect(page).toHaveURL(/\/fan\/?$/)
  await expect(page.locator('a[href="/matches/demo"]')).toHaveCount(1)

  const isMobile = await page.evaluate(
    () => window.matchMedia('(max-width: 767px)').matches,
  )
  if (isMobile) {
    await expect(
      page.getByRole('navigation', { name: 'Fan shortcuts' }).locator('a'),
    ).toHaveCount(3)
    await expect(
      page.getByRole('button', { name: 'Open navigation menu' }),
    ).toBeHidden()
  }

  await page.locator('a[href="/matches/demo"]').click()
  await expect(page).toHaveURL(/\/matches\/demo$/)
  await page
    .getByRole('navigation', { name: 'Match sections' })
    .getByRole('link', { name: 'Fan Chat' })
    .click()
  await expect(page).toHaveURL(/\/matches\/demo\/chat$/)
  await expect(page.getByLabel('Chat message')).toBeVisible()
  await page.getByRole('link', { name: 'All Matches' }).click()
  await expect(page).toHaveURL(/\/fan\/?$/)

  await page.getByRole('button', { name: 'Open fan profile menu' }).click()
  await page.getByRole('menuitem', { name: 'Logout' }).click()
  await expect(page).toHaveURL('/')
  await expect(
    page.getByRole('heading', { name: 'Every ball brings fans closer.' }),
  ).toBeVisible()

  await page.goBack()
  await expect(page).toHaveURL(/\/login$/)

  await page.goto('/account')
  await expect(page).toHaveURL(/\/login$/)
  await page.getByLabel('Email').fill('fan@example.test')
  await page.locator('input[name="password"]').fill('test-password')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(/\/account$/)

  await page.goto('/admin')
  await expect(page).toHaveURL(/\/unauthorized$/)
  await expect(
    page.getByRole('heading', { name: 'Administrator access required' }),
  ).toBeVisible()
  await expect(
    page
      .getByRole('link', { name: 'Request Admin Access', exact: true })
      .first(),
  ).toHaveAttribute('href', '/admin/request')
  await page
    .getByRole('main')
    .getByRole('link', { name: 'Back to Matches' })
    .click()
  await expect(page).toHaveURL(/\/fan\/?$/)
})

test('Google-only fans get one account URL and a set-password flow', async ({
  page,
}) => {
  const fanUser = { id: 'google-only-fan', name: 'Google fan', role: 'fan' }
  await page.addInitScript((user) => {
    localStorage.setItem(
      'krikbuzz-live-session',
      JSON.stringify({
        state: { ...user, token: 'google-only-session' },
        version: 0,
      }),
    )
  }, fanUser)
  await page.route('**/api/me', (route) =>
    route.fulfill({
      json: {
        user: fanUser,
        predictions: [],
        emailVerified: true,
        hasPassword: false,
      },
    }),
  )
  await page.route('**/api/push/config', (route) =>
    route.fulfill({ json: { publicKey: null } }),
  )

  await page.goto('/account')
  await expect(page).toHaveURL(/\/account$/)
  await expect(
    page.getByRole('navigation', { name: 'fan navigation' }),
  ).toHaveCount(0)
  await expect(
    page.getByRole('link', { name: 'Set password' }),
  ).toHaveAttribute('href', '/set-password')

  await page.getByRole('button', { name: 'Open fan profile menu' }).click()
  await expect(page.getByRole('menuitem', { name: 'My Account' })).toHaveCount(
    0,
  )
  await expect(
    page.getByRole('menuitem', { name: 'Change Password' }),
  ).toHaveCount(0)
  await page.goto('/change-password')
  await expect(page).toHaveURL(/\/set-password$/)
  await expect(
    page.getByRole('heading', { name: 'Set password' }),
  ).toBeVisible()
  await expect(page.getByLabel('Current password')).toHaveCount(0)
})

test('admin signs in to the admin console', async ({ page }) => {
  await page.route('**/api/auth/login', (route) =>
    route.fulfill({
      json: {
        token: 'admin-test-token',
        user: { id: 'admin-test', name: 'Test admin', role: 'admin' },
      },
    }),
  )
  await page.route('**/api/me', (route) =>
    route.fulfill({
      json: {
        user: { id: 'admin-test', name: 'Test admin', role: 'admin' },
        predictions: [],
      },
    }),
  )
  await page.route('**/api/matches', (route) =>
    route.fulfill({ json: { matches: [] } }),
  )
  await page.route('**/api/admin/ai-usage', (route) =>
    route.fulfill({
      json: {
        scope: 'api-process',
        resetOnRestart: true,
        requestsPerMinute: { gemini: 30, groq: 30 },
        providers: {
          gemini: {
            requests: 12,
            successes: 10,
            failures: 2,
            retries: 1,
            rateLimited: 1,
            promptTokens: 100,
            completionTokens: 20,
            totalTokens: 120,
          },
        },
      },
    }),
  )

  await page.goto('/login')
  await page.getByLabel('Email').fill('admin@example.test')
  await page.locator('input[name="password"]').fill('test-password')
  await page.getByRole('button', { name: 'Sign in' }).click()

  await expect(page).toHaveURL(/\/admin$/)
  await expect(
    page.getByRole('heading', { name: 'Admin Console' }),
  ).toBeVisible()
  await expect(
    page.getByRole('heading', { name: 'AI provider usage' }),
  ).toBeVisible()
  await expect(page.getByText('12', { exact: true })).toBeVisible()
  const menuButton = page.getByRole('button', {
    name: 'Open navigation menu',
  })
  const isMobile = await page.evaluate(
    () => window.matchMedia('(max-width: 1023px)').matches,
  )
  if (isMobile) await menuButton.click()
  const adminNavigation = page.getByRole('navigation', {
    name: isMobile ? 'Mobile navigation' : 'admin navigation',
  })
  await expect(adminNavigation).toBeVisible()
  await expect(
    adminNavigation.getByRole('link', { name: 'Admin Dashboard' }),
  ).toBeVisible()
  await expect(adminNavigation.getByText('My Predictions')).toHaveCount(0)

  await page.goto('/account')
  await expect(page.getByRole('link', { name: 'Admin Console' })).toHaveCount(1)
  await expect(
    page.getByRole('heading', { name: 'My Predictions' }),
  ).toHaveCount(0)

  await page.goto('/profile')
  await expect(page).toHaveURL(/\/profile$/)
  await expect(
    page.getByRole('heading', { name: 'Page not found' }),
  ).toBeVisible()

  await page.goto('/fan/')
  await expect(page).toHaveURL(/\/unauthorized$/)
  await expect(
    page.getByRole('heading', { name: 'Fan account required' }),
  ).toBeVisible()
  await expect(
    page.getByRole('link', { name: 'Request Admin Access' }),
  ).toHaveCount(0)
  await page.getByRole('link', { name: 'Back to Admin Dashboard' }).click()
  await expect(page).toHaveURL(/\/admin$/)
})

test('admin header omits simulator shortcut and dashboard refreshes after inactivity', async ({
  page,
}) => {
  const adminUser = { id: 'anchor-admin', name: 'Anchor Admin', role: 'admin' }
  await page.addInitScript((user) => {
    localStorage.setItem(
      'krikbuzz-live-session',
      JSON.stringify({
        state: { ...user, token: 'anchor-admin-token' },
        version: 0,
      }),
    )
  }, adminUser)
  await page.route('**/api/me', (route) =>
    route.fulfill({ json: { user: adminUser, predictions: [] } }),
  )
  let matchSeq = 1
  let matchRequests = 0
  await page.route('**/api/matches', (route) => {
    matchRequests += 1
    return route.fulfill({
      json: {
        matches: [
          {
            id: 'demo',
            seq: matchSeq,
            state: { ...startInnings(), runs: matchSeq },
            home: 'Coastal XI',
            away: 'Hill XI',
            simulated: true,
          },
        ],
      },
    })
  })
  await page.route('**/api/admin/ai-usage', (route) =>
    route.fulfill({
      json: {
        scope: 'api-process',
        resetOnRestart: true,
        requestsPerMinute: { gemini: 30, groq: 30 },
        providers: {},
      },
    }),
  )

  await page.goto('/admin')
  await expect(
    page.getByRole('heading', { name: 'Admin Console' }),
  ).toBeVisible()

  const isMobile = await page.evaluate(
    () => window.matchMedia('(max-width: 1023px)').matches,
  )
  const menuButton = page.getByRole('button', {
    name: 'Open navigation menu',
  })
  if (isMobile) await menuButton.click()
  const navigation = page.getByRole('navigation', {
    name: isMobile ? 'Mobile navigation' : 'admin navigation',
  })
  const dashboardLink = navigation.getByRole('link', {
    name: 'Admin Dashboard',
  })
  await expect(
    navigation.getByRole('link', { name: 'Simulator Controls' }),
  ).toHaveCount(0)
  await expect(dashboardLink).toHaveAttribute('aria-current', 'location')
  await page.locator('#simulator-controls').scrollIntoViewIfNeeded()
  await expect(page.locator('#simulator-controls')).toBeInViewport()
  await expect(
    page.getByRole('button', { name: 'Simulate Delivery' }),
  ).toBeVisible()

  const updatedNavigation = page.getByRole('navigation', {
    name: isMobile ? 'Mobile navigation' : 'admin navigation',
  })
  await updatedNavigation.getByRole('link', { name: 'Admin Dashboard' }).click()
  await expect(page).toHaveURL(/#admin-dashboard$/)
  await expect(page.locator('#admin-dashboard')).toBeInViewport()

  await expect(page.getByText('1/0', { exact: true })).toBeVisible()
  const initialMatchRequests = matchRequests
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      value: 'hidden',
    })
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await page.waitForTimeout(5200)
  expect(matchRequests).toBe(initialMatchRequests)

  matchSeq = 2
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      value: 'visible',
    })
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await expect(page.getByText('2/0', { exact: true })).toBeVisible()
  await expect.poll(() => matchRequests).toBe(initialMatchRequests + 1)
})

test('public, fan and admin layouts fit supported viewport widths', async ({
  page,
}) => {
  const widths = [320, 375, 390, 430, 768, 1024, 1280, 1440, 1920]
  let serverRole: 'fan' | 'admin' = 'fan'
  await page.route('**/api/me', (route) =>
    route.fulfill({
      json: {
        user: {
          id: 'responsive-user',
          name: 'Responsive user',
          role: serverRole,
        },
        predictions: [],
      },
    }),
  )
  await page.route('**/api/matches', (route) =>
    route.fulfill({ json: { matches: [] } }),
  )
  await page.route('**/api/matches/demo/leaderboard', (route) =>
    route.fulfill({ json: { leaderboard: [] } }),
  )
  await page.route('**/api/admin/ai-usage', (route) =>
    route.fulfill({
      json: {
        scope: 'api-process',
        resetOnRestart: true,
        requestsPerMinute: { gemini: 30, groq: 30 },
        providers: {},
      },
    }),
  )

  const assertNoHorizontalOverflow = async () => {
    const scrollWidth = await page.evaluate(
      () => document.documentElement.scrollWidth,
    )
    expect(scrollWidth).toBeLessThanOrEqual(page.viewportSize()!.width)
  }
  const assertHeaderBreakpoint = async (
    variant: 'public' | 'fan' | 'admin',
    desktopWidth: number,
    width: number,
  ) => {
    const navigation = page.getByRole('navigation', {
      name: `${variant} navigation`,
    })
    const menuButton = page.getByRole('button', {
      name: 'Open navigation menu',
    })
    if (width >= desktopWidth) {
      await expect(navigation).toBeVisible()
      await expect(menuButton).toBeHidden()
    } else if (variant === 'fan') {
      await expect(navigation).toBeHidden()
      await expect(menuButton).toBeHidden()
    } else {
      await expect(navigation).toBeHidden()
      await expect(menuButton).toBeVisible()
    }
  }
  const setPersistedRole = async (role: 'fan' | 'admin') => {
    await page.evaluate((persistedRole) => {
      localStorage.setItem(
        'krikbuzz-live-session',
        JSON.stringify({
          state: {
            token: 'responsive-session',
            id: 'responsive-user',
            name: 'Responsive user',
            role: persistedRole,
          },
          version: 0,
        }),
      )
    }, role)
  }

  await page.goto('/')
  for (const width of widths) {
    await page.setViewportSize({ width, height: 900 })
    await assertNoHorizontalOverflow()
    await assertHeaderBreakpoint('public', 768, width)
  }

  await setPersistedRole('fan')
  await page.reload()
  await page.goto('/fan/')
  await expect(
    page.getByRole('navigation', { name: 'fan navigation' }),
  ).toBeAttached()
  for (const width of widths) {
    await page.setViewportSize({ width, height: 900 })
    await assertNoHorizontalOverflow()
    await assertHeaderBreakpoint('fan', 1024, width)
  }

  serverRole = 'admin'
  await setPersistedRole('admin')
  await page.reload()
  await page.goto('/admin')
  await expect(
    page.getByRole('navigation', { name: 'admin navigation' }),
  ).toBeAttached()
  for (const width of widths) {
    await page.setViewportSize({ width, height: 900 })
    await assertNoHorizontalOverflow()
    await assertHeaderBreakpoint('admin', 1024, width)
  }
})

for (const action of ['signup', 'login']) {
  test(
    'Google ' +
      action +
      ' sends the ID credential and restores the server role',
    async ({ page }) => {
      const user = { id: 'google-test', name: 'Google fan', role: 'fan' }
      await page.route('**/api/auth/google/config', (route) =>
        route.fulfill({
          json: { clientId: 'local.apps.googleusercontent.com' },
        }),
      )
      await page.route('https://accounts.google.com/gsi/client', (route) =>
        route.fulfill({
          contentType: 'text/javascript',
          body: `
 window.google={accounts:{id:{
 initialize(config){this.callback=config.callback},
 renderButton(el){
 const button=document.createElement('button')
 button.textContent='Continue with Google'
 button.onclick=()=>this.callback({credential:'local-id-token'})
 el.appendChild(button)
 }
 }}}
 `,
        }),
      )
      await page.route('**/api/auth/' + action, async (route) => {
        expect(route.request().postDataJSON()).toEqual({
          provider: 'google',
          credential: 'local-id-token',
        })
        await route.fulfill({ json: { user, token: 'local-session' } })
      })
      await page.route('**/api/me', (route) =>
        route.fulfill({ json: { user, predictions: [] } }),
      )
      await page.goto('/' + action)
      await page.getByRole('button', { name: 'Continue with Google' }).click()
      await expect(page).toHaveURL(/\/fan\/?$/)
    },
  )
}

test('password recovery submits an email code and returns to login', async ({
  page,
}) => {
  await page.route('**/api/auth/password/request', (route) =>
    route.fulfill({ status: 202, json: { status: 'accepted' } }),
  )
  await page.route('**/api/auth/password/reset', (route) =>
    route.fulfill({ status: 204 }),
  )
  await page.goto('/forgot-password')
  await page.getByLabel('Email').fill('fan@example.com')
  await page.getByRole('button', { name: 'Request code' }).click()
  await expect(page.getByLabel('Email')).toHaveValue('fan@example.com')
  await page.getByLabel('Verification code').fill('123456')
  await page.getByLabel('New password').fill('demo-password')
  await page.getByLabel('Confirm password').fill('demo-password')
  await page.getByRole('button', { name: 'Save password' }).click()
  await expect(page).toHaveURL(/\/login$/)
  await expect(
    page.getByRole('status').filter({
      hasText: 'Password saved. Please sign in with your new password.',
    }),
  ).toBeVisible()
})

test('cached scorecard can retry session restoration without an online event', async ({
  page,
}) => {
  const user = { id: 'offline-fan', name: 'Offline fan', role: 'fan' }
  const state = deliver(startInnings(), 'four').state
  await page.addInitScript(
    ({ user, state }) => {
      Object.defineProperty(navigator, 'onLine', {
        configurable: true,
        value: false,
      })
      localStorage.setItem(
        'krikbuzz-live-session',
        JSON.stringify({
          state: { ...user, token: 'cached-token' },
          version: 0,
        }),
      )
      localStorage.setItem(
        'krikbuzz-offline-balls:demo',
        JSON.stringify([
          {
            seq: 1,
            innings: 1,
            state,
            score: { runs: 4, wickets: 0, overs: '0.1' },
            outcome: 'four',
          },
        ]),
      )
    },
    { user, state },
  )
  let available = false
  await page.route('**/api/me', (route) =>
    available
      ? route.fulfill({ json: { user, predictions: [] } })
      : route.abort('internetdisconnected'),
  )
  await page.goto('/matches/demo')
  await expect(
    page.getByRole('heading', { name: /4\/0 \(0\.1 overs\)/ }),
  ).toBeVisible()
  await expect(page.getByText(/saved snapshot \(delivery #1\)/)).toBeVisible()
  available = true
  await page.evaluate(() =>
    Object.defineProperty(navigator, 'onLine', { value: true }),
  )
  await page.getByRole('button', { name: 'Reconnect' }).click()
  await expect(
    page.getByRole('heading', { name: 'Coastal XI vs Hill XI' }),
  ).toBeVisible()
  await expect(
    page.getByRole('button', { name: 'Open fan profile menu' }),
  ).toBeVisible()
})

test('unknown match shows a recovery link', async ({ page }) => {
  await page.goto('/matches/unknown-id')
  await expect(
    page.getByRole('heading', { name: 'Page not found' }),
  ).toBeVisible()
  await expect(
    page.getByRole('link', { name: 'Open Live Demo' }),
  ).toHaveAttribute('href', '/matches/demo')
})
