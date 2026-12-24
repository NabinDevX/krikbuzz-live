import pino, { type DestinationStream } from 'pino'

const redactedFields = [
  'authorization',
  'headers.authorization',
  'password',
  '*.password',
  'token',
  '*.token',
  'apiKey',
  '*.apiKey',
  'api_key',
  '*.api_key',
  'JWT_SECRET',
  'POSTGRES_DATABASE_URL',
  'REDIS_URL',
  'GEMINI_API_KEY',
  'GROQ_API_KEY',
  'BREVO_API_KEY',
]

export function createLogger(service: string, destination?: DestinationStream) {
  return pino(
    {
      name: service,
      level: process.env.LOG_LEVEL ?? 'info',
      redact: { paths: redactedFields, censor: '[Redacted]' },
    },
    destination,
  )
}
