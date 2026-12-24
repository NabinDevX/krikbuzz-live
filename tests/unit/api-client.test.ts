import { afterEach, expect, test } from 'bun:test'
import { apiRequest } from '../../apps/web/src/lib/api/client'

const originalFetch = globalThis.fetch

function stubFetch(response: Response) {
  globalThis.fetch = Object.assign(
    async (..._args: Parameters<typeof fetch>) => response,
    { preconnect: originalFetch.preconnect },
  )
}

afterEach(() => {
  globalThis.fetch = originalFetch
})

test('API client rejects successful responses that are not valid JSON', async () => {
  stubFetch(
    new Response('<html>not json</html>', {
      status: 200,
      headers: { 'Content-Type': 'text/html' },
    }),
  )

  await expect(apiRequest('health')).rejects.toMatchObject({
    message: 'The server returned an invalid response.',
    status: 200,
  })
})

test('API client accepts explicit no-content responses', async () => {
  stubFetch(new Response(null, { status: 204 }))

  expect(await apiRequest<void>('health')).toBeUndefined()
})
