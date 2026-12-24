import { expect, test } from 'bun:test'
import { PassThrough } from 'node:stream'
import { createLogger } from '../../packages/logger/src'

test('logger includes service context and redacts credentials', async () => {
  const destination = new PassThrough()
  const output = new Promise<string>((resolve) => {
    destination.once('data', (chunk) => resolve(chunk.toString()))
  })
  const logger = createLogger('test-service', destination)

  logger.info(
    {
      authorization: 'bearer-secret',
      apiKey: 'provider-secret',
      nested: { password: 'password-secret' },
    },
    'test event',
  )

  const entry = await output
  expect(entry).toContain('"name":"test-service"')
  expect(entry).not.toContain('bearer-secret')
  expect(entry).not.toContain('provider-secret')
  expect(entry).not.toContain('password-secret')
  expect(entry).toContain('[Redacted]')
})
