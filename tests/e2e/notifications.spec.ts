import { test, expect, type Page } from '@playwright/test'
import { startInnings, deliver } from '../../packages/engine/src'

const fan = { id: 'notifications-fan', name: 'Test fan', role: 'fan' }
const demo = {
  id: 'demo',
  home: 'Coastal XI',
  away: 'Hill XI',
  state: startInnings(),
  seq: 0,
  simulated: true,
}
const switchFor = (page: Page) =>
  page.getByRole('switch', { name: 'Wicket alerts' })

test.beforeEach(async ({ page }) => {
  await page.route('https://**/*', (route) => route.abort())
  await page.route('**/api/me', (route) =>
    route.fulfill({
      json: { user: fan, predictions: [], emailVerified: true },
    }),
  )
  await page.route('**/api/matches', (route) =>
    route.fulfill({ json: { matches: [demo] } }),
  )
  await page.addInitScript((user) => {
    localStorage.setItem(
      'krikbuzz-live-session',
      JSON.stringify({
        state: { ...user, token: 'notification-test' },
        version: 0,
      }),
    )
    class FakeNotification {
      static permission = sessionStorage.getItem('permission') || 'default'
      static async requestPermission() {
        sessionStorage.setItem('requested', 'yes')
        this.permission = sessionStorage.getItem('decision') || 'granted'
        sessionStorage.setItem('permission', this.permission)
        return this.permission
      }
      constructor(title: string, options: NotificationOptions) {
        sessionStorage.setItem(
          'lastAlert',
          JSON.stringify({ title, ...options }),
        )
        sessionStorage.setItem(
          'alertCount',
          String(Number(sessionStorage.getItem('alertCount')) + 1),
        )
      }
    }
    Object.defineProperty(window, 'Notification', {
      value: FakeNotification,
      configurable: true,
    })
  }, fan)
})

test('profile opt-in notifies only live wickets and the match bell turns it off', async ({
  page,
}) => {
  await page.goto('/profile')
  const toggle = switchFor(page)
  await expect(toggle).toHaveAttribute('aria-checked', 'false')
  expect(
    await page.evaluate(() => sessionStorage.getItem('requested')),
  ).toBeNull()
  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-checked', 'true')
  await expect(page.getByText(/while the live score is open/)).toBeVisible()
  expect(await page.evaluate(() => sessionStorage.getItem('requested'))).toBe(
    'yes',
  )
  await page.reload()
  await expect(toggle).toHaveAttribute('aria-checked', 'true')
  const first = deliver(startInnings(), 'wicket').state
  const second = deliver(first, 'wicket').state
  function wicket(seq: number, state: typeof first) {
    return JSON.stringify({
      type: 'ball',
      seq,
      matchId: 'demo',
      innings: 1,
      over: 1,
      isWicket: true,
      outcome: 'wicket',
      state,
      score: { runs: 0, wickets: seq, overs: '0.' + seq },
    })
  }
  await page.routeWebSocket(/\/ws\?/, (socket) => {
    socket.send(wicket(1, first))
    socket.send(JSON.stringify({ type: 'caught_up', seq: 1 }))
    socket.send(wicket(2, second))
    socket.send(wicket(2, second))
  })
  await page.getByRole('link', { name: 'Live demo', exact: true }).click()
  await expect
    .poll(() => page.evaluate(() => sessionStorage.getItem('lastAlert')))
    .toContain('wicket-demo-2')
  const bell = page.getByRole('button', { name: 'Page alerts on' })
  await expect(bell).toHaveAttribute('aria-pressed', 'true')
  await bell.click()
  await expect(
    page.getByRole('button', { name: 'Enable wicket alerts' }),
  ).toHaveAttribute('aria-pressed', 'false')
  expect(await page.evaluate(() => sessionStorage.getItem('alertCount'))).toBe(
    '1',
  )
  await page.goto('/profile')
  await expect(toggle).toHaveAttribute('aria-checked', 'false')
})

test('denied permission keeps alerts off and explains how to unblock them', async ({
  page,
}) => {
  await page.goto('/profile')
  await page.evaluate(() => sessionStorage.setItem('decision', 'denied'))
  const toggle = switchFor(page)
  await toggle.click()
  await expect(toggle).toBeDisabled()
  await expect(toggle).toHaveAttribute('aria-checked', 'false')
  await expect(page.getByText(/Notifications are blocked/)).toBeVisible()
})

test('unsupported browsers show a disabled switch', async ({ page }) => {
  await page.addInitScript(() =>
    Object.defineProperty(window, 'Notification', {
      value: undefined,
      configurable: true,
    }),
  )
  await page.goto('/profile')
  await expect(switchFor(page)).toBeDisabled()
  await expect(
    page.getByText(/Browser notifications are unavailable/),
  ).toBeVisible()
})

test('profile registers background push and keeps it enabled if removal fails', async ({
  page,
}) => {
  const subscription = {
    endpoint: 'https://fcm.googleapis.com/test',
    keys: { auth: 'a'.repeat(22), p256dh: 'b'.repeat(87) },
  }
  await page.addInitScript((data) => {
    const sub = { toJSON: () => data }
    const pushManager = {
      getSubscription: async () =>
        sessionStorage.getItem('subscribed') ? sub : null,
      subscribe: async (options: PushSubscriptionOptionsInit) => {
        if (
          !options.userVisibleOnly ||
          options.applicationServerKey !== 'test-public'
        )
          throw Error('Incorrect subscription options')
        sessionStorage.setItem('subscribed', 'yes')
        return sub
      },
    }
    Object.defineProperty(window, 'PushManager', { value: class {} })
    Object.defineProperty(navigator, 'serviceWorker', {
      value: { getRegistration: async () => ({ active: true, pushManager }) },
    })
  }, subscription)
  const methods: string[] = []
  await page.route('**/api/push/config', (route) =>
    route.fulfill({ json: { publicKey: 'test-public' } }),
  )
  await page.route('**/api/matches/demo/push', (route) => {
    expect(route.request().postDataJSON()).toEqual(subscription)
    methods.push(route.request().method())
    return route.fulfill({ status: methods.length === 2 ? 503 : 204 })
  })
  await page.goto('/account')
  const toggle = switchFor(page)
  await toggle.click()
  await expect(page.getByText(/Background alerts are on/)).toBeVisible()
  await page.reload()
  await expect(toggle).toHaveAttribute('aria-checked', 'true')
  await toggle.click()
  await expect(page.getByText(/Could not update wicket alerts/)).toBeVisible()
  await expect(toggle).toHaveAttribute('aria-checked', 'true')
  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-checked', 'false')
  expect(methods).toEqual(['POST', 'DELETE', 'DELETE'])
})
