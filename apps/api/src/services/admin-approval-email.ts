function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => {
    switch (character) {
      case '&':
        return '&amp;'
      case '<':
        return '&lt;'
      case '>':
        return '&gt;'
      case '"':
        return '&quot;'
      default:
        return '&#39;'
    }
  })
}

export function createAdminApprovalEmail({
  name,
  email,
  token,
  webOrigin,
  senderEmail,
}: {
  name: string
  email: string
  token: string
  webOrigin: string
  senderEmail: string
}) {
  const safeName = escapeHtml(name)
  const safeEmail = escapeHtml(email)
  const safeSenderEmail = escapeHtml(senderEmail)
  const encodedToken = encodeURIComponent(token)
  const reviewUrl = `${webOrigin}/admin/decision/${encodedToken}`
  const apiUrl = `${webOrigin}/api/auth/admin/decision/${encodedToken}`
  const logoUrl = `${webOrigin}/favicon.png`
  const buttonStyle =
    'display:inline-block;margin:0 12px 8px 0;padding:13px 20px;border-radius:8px;font-weight:700;text-decoration:none;text-align:center'
  const fallbackButton = (decision: 'accept' | 'reject', label: string) =>
    `<a href="${reviewUrl}?decision=${decision}" style="${buttonStyle};${decision === 'accept' ? 'background:#0f3d2e;color:#fff' : 'border:1px solid #ba1a1a;color:#ba1a1a'}">${label}</a>`
  const ampForm = (decision: 'accept' | 'reject', label: string) => `
    <form method="post" action-xhr="${apiUrl}">
      <input type="hidden" name="decision" value="${decision}">
      <input type="hidden" name="confirmed" value="true">
      <button type="submit" class="${decision}">${label}</button>
      <div submit-success>Decision recorded. This one-time link is no longer active.</div>
      <div submit-error>Could not process this request. Use the secure review link below.</div>
    </form>`

  return {
    html: `<!doctype html><html><body style="margin:0;background:#f2f4f2;font-family:Arial,sans-serif;color:#191c1b">
      <div style="max-width:640px;margin:32px auto;padding:28px;background:#fff;border:1px solid #dce3de;border-radius:16px">
        <div style="display:flex;align-items:center;gap:12px;margin-bottom:24px">
          <img src="${logoUrl}" width="48" height="48" alt="Krikbuzz Live logo" style="display:block;border:0;border-radius:12px">
          <strong style="font-size:22px;color:#0f3d2e">Krikbuzz Live</strong>
        </div>
        <h1 style="font-size:22px;margin:0 0 8px">Administrator request</h1>
        <p style="margin:0 0 20px;color:#414944">Review the applicant details before approving or rejecting access.</p>
        <div style="padding:18px;background:#f2f4f2;border-radius:12px;margin-bottom:20px">
          <p style="margin:0 0 6px;font-size:12px;font-weight:bold;text-transform:uppercase;letter-spacing:.06em">Applicant</p>
          <p style="margin:0 0 4px;font-size:18px;font-weight:bold">${safeName}</p>
          <p style="margin:0">${safeEmail}</p>
        </div>
        <p style="margin:0 0 18px">Sent by ${safeSenderEmail}. Gmail users can approve or reject directly in the message when dynamic email is enabled. Otherwise, these buttons open a secure confirmation page.</p>
        <div style="display:flex;gap:12px;flex-wrap:wrap">${fallbackButton('accept', 'Approve request')}${fallbackButton('reject', 'Reject request')}</div>
        <p style="margin:22px 0 0;color:#626b66;font-size:13px">This request expires in 24 hours. If you did not expect it, do not approve it.</p>
      </div>
    </body></html>`,
    text: `Krikbuzz Live administrator request\n\nApplicant: ${name}\nEmail: ${email}\nSent by: ${senderEmail}\n\nApprove request (secure confirmation): ${reviewUrl}?decision=accept\nReject request (secure confirmation): ${reviewUrl}?decision=reject\n\nThis request expires in 24 hours.`,
    ampHtml: `<!doctype html>
<html ⚡4email data-css-strict lang="en">
  <head>
    <meta charset="utf-8">
    <script async src="https://cdn.ampproject.org/v0.js"></script>
    <script async custom-element="amp-form" src="https://cdn.ampproject.org/v0/amp-form-0.1.js"></script>
    <style amp4email-boilerplate>body{visibility:hidden}</style>
    <style amp-custom>
      body{margin:0;background:#f2f4f2;color:#191c1b;font-family:Arial,sans-serif}
      main{max-width:600px;margin:24px auto;padding:24px;background:#fff;border:1px solid #dce3de;border-radius:16px}
      header{display:flex;align-items:center;gap:12px;margin-bottom:20px}
      h1{font-size:22px;margin:0 0 8px}
      .brand{font-size:20px;font-weight:700;color:#0f3d2e}
      .applicant{padding:16px;background:#f2f4f2;border-radius:12px;margin:18px 0}
      .buttons{display:flex;margin-top:20px}
      .buttons form{flex:1}
      .buttons form:first-child{margin-right:12px}
      button{width:100%;padding:13px 12px;border:0;border-radius:8px;font-size:14px;font-weight:700}
      button.approve{background:#0f3d2e;color:#fff}
      button.reject{background:#fff;color:#ba1a1a;border:1px solid #ba1a1a}
      .note{font-size:13px;color:#626b66}
      [submit-success],[submit-error]{margin-top:12px;font-weight:700}
    </style>
  </head>
  <body>
    <main>
      <header>
        <amp-img src="${logoUrl}" width="48" height="48" layout="fixed" alt="Krikbuzz Live logo"></amp-img>
        <span class="brand">Krikbuzz Live</span>
      </header>
      <h1>Administrator request</h1>
      <p>Sent by ${safeSenderEmail}.</p>
      <p>Review the applicant details before deciding.</p>
      <section class="applicant">
        <strong>${safeName}</strong><br>
        <span>${safeEmail}</span>
      </section>
      <p>Approving grants administrator access, including permission to trigger match deliveries through the simulator API.</p>
      <div class="buttons">${ampForm('accept', 'Approve request')}${ampForm('reject', 'Reject request')}</div>
      <p class="note">This request expires in 24 hours. These actions are one-time and cannot be undone.</p>
      <p class="note">If inline actions are unavailable, open the secure review page from the standard email view.</p>
    </main>
  </body>
</html>`,
  }
}
