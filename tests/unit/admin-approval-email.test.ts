import { expect, test } from 'bun:test'
import { createAdminApprovalEmail } from '../../apps/api/src/services/admin-approval-email'

test('owner approval email has safe applicant details, inline AMP actions, and a fallback', () => {
  const message = createAdminApprovalEmail({
    name: '<Applicant & Co>',
    email: 'applicant@example.com',
    token: 'one-time-token',
    webOrigin: 'https://krikbuzzlive.nabinbera.in',
    senderEmail: 'krikbuzz.live@nabinbera.in',
  })

  expect(message.html).toContain('&lt;Applicant &amp; Co&gt;')
  expect(message.html).toContain('applicant@example.com')
  expect(message.html).toContain('/favicon.png')
  expect(message.html).toContain('margin:0 12px 8px 0')
  expect(message.html).toContain('?decision=accept')
  expect(message.html).toContain('?decision=reject')
  expect(message.ampHtml).toContain('<html ⚡4email')
  expect(message.ampHtml).toContain(
    'action-xhr="https://krikbuzzlive.nabinbera.in/api/auth/admin/decision/one-time-token"',
  )
  expect(message.ampHtml).toContain('Sent by krikbuzz.live@nabinbera.in.')
  expect(message.ampHtml).toContain('name="decision" value="accept"')
  expect(message.ampHtml).toContain('name="decision" value="reject"')
  expect(message.ampHtml).toContain(
    '.buttons form:first-child{margin-right:12px}',
  )
})
