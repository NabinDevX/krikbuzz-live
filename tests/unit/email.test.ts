import { expect, test } from 'bun:test'
import {
  mockEmailProvider,
  type EmailMessage,
} from '../../apps/api/src/services/email'

test('mock email provider captures delivery without external requests', async () => {
  const delivered: EmailMessage[] = []
  const provider = mockEmailProvider(delivered)
  await provider.send({
    to: 'fan@example.com',
    subject: 'Test',
    html: '<p>Code</p>',
    text: 'Code',
  })
  expect(delivered).toHaveLength(1)
  expect(delivered[0]?.to).toBe('fan@example.com')
})
