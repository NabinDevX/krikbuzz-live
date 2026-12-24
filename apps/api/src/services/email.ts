import { loadServerEnv } from '@krikbuzz/env'
import { createTransport } from 'nodemailer'

export interface EmailMessage {
  to: string
  subject: string
  html: string
  text: string
  ampHtml?: string
}

export interface EmailProvider {
  send(message: EmailMessage): Promise<void>
}

export function mockEmailProvider(
  delivered: EmailMessage[] = [],
): EmailProvider {
  return {
    async send(message) {
      delivered.push(message)
    },
  }
}

export function brevoProvider(): EmailProvider {
  return {
    async send(message) {
      const env = loadServerEnv({ brevo: true })
      if (message.ampHtml && env.AMP_EMAIL_ENABLED) {
        const transport = createTransport({
          host: env.BREVO_SMTP_HOST,
          port: env.BREVO_SMTP_PORT,
          secure: env.BREVO_SMTP_PORT === 465,
          auth: {
            user: env.BREVO_SMTP_LOGIN,
            pass: env.BREVO_SMTP_PASSWORD,
          },
          connectionTimeout: 10000,
          greetingTimeout: 10000,
          socketTimeout: 15000,
        })
        try {
          await transport.sendMail({
            from: {
              name: env.BREVO_SENDER_NAME,
              address: env.BREVO_SENDER_EMAIL!,
            },
            to: message.to,
            subject: message.subject,
            text: message.text,
            html: message.html,
            amp: message.ampHtml,
          })
        } finally {
          transport.close()
        }
        return
      }

      let lastError: unknown
      for (let attempt = 0; attempt < 3; attempt++) {
        const controller = new AbortController()
        const timer = setTimeout(() => controller.abort(), 10000)
        try {
          const response = await fetch('https://api.brevo.com/v3/smtp/email', {
            method: 'POST',
            headers: {
              'api-key': env.BREVO_API_KEY!,
              'content-type': 'application/json',
            },
            body: JSON.stringify({
              sender: {
                name: env.BREVO_SENDER_NAME,
                email: env.BREVO_SENDER_EMAIL,
              },
              to: [{ email: message.to }],
              subject: message.subject,
              htmlContent: message.html,
              textContent: message.text,
            }),
            signal: controller.signal,
          })
          if (!response.ok) throw new Error('Brevo delivery failed')
          return
        } catch (error) {
          lastError = error
          await Bun.sleep(200 * 2 ** attempt)
        } finally {
          clearTimeout(timer)
        }
      }
      throw lastError
    },
  }
}
