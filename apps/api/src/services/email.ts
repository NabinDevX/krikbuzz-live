import { loadServerEnv } from '@krikbuzz/env'

export interface EmailMessage {
  to: string
  subject: string
  html: string
  text: string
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
