export { postgresConfig, redisConfig } from './stores'

const truthy = new Set(['1', 'true', 'yes', 'on'])
const falsy = new Set(['0', 'false', 'no', 'off'])

export type AiProvider = 'gemini' | 'groq'
export type AiFallbackProvider = AiProvider | 'none'
export type NodeEnvironment = 'development' | 'test' | 'production'

const defaults = {
  AI_PROVIDER: 'gemini' as AiProvider,
  AI_FALLBACK_PROVIDER: 'groq' as AiFallbackProvider,
  AI_REQUEST_TIMEOUT_MS: 10000,
  AI_PROVIDER_RETRIES: 2,
  SIMULATOR_INTERVAL_MS: 2500,
  SIMULATOR_ENABLED: true,
  GEMINI_REQUESTS_PER_MINUTE: 30,
  GROQ_REQUESTS_PER_MINUTE: 30,
} as const

function parseNodeEnvironment(value: string | undefined): NodeEnvironment {
  const normalized = value?.trim().toLowerCase() || 'development'
  if (
    normalized !== 'development' &&
    normalized !== 'test' &&
    normalized !== 'production'
  )
    throw new Error('NODE_ENV must be development, test, or production')
  return normalized
}

export function parseBoolean(value: string | undefined, fallback = false) {
  if (value === undefined || value.trim() === '') return fallback
  const normalized = value.trim().toLowerCase()
  if (truthy.has(normalized)) return true
  if (falsy.has(normalized)) return false
  throw new Error('Invalid boolean environment value')
}

function parseTestPort(value: string | undefined) {
  if (value === undefined || value.trim() === '') return 4000
  const port = Number(value)
  if (!Number.isInteger(port) || port < 0 || port > 65535)
    throw new Error('Invalid test API_PORT')
  return port
}

function parseSmtpPort(value: string | undefined) {
  if (value === undefined || value.trim() === '') return 587
  const port = Number(value)
  if (!Number.isInteger(port) || port < 1 || port > 65535)
    throw new Error('Invalid BREVO_SMTP_PORT')
  return port
}

export function parseSimulatorInterval(value: string | undefined) {
  if (value === undefined || value.trim() === '') return 2500
  const interval = Number(value)
  if (!Number.isInteger(interval) || interval < 100)
    throw new Error('Invalid SIMULATOR_INTERVAL_MS')
  return interval
}

export interface ServerEnvOptions {
  jwt?: boolean
  ai?: boolean
  brevo?: boolean
  owner?: boolean
}

export function loadServerEnv(options: ServerEnvOptions = {}) {
  const env = process.env
  const nodeEnv = parseNodeEnvironment(env.NODE_ENV)
  const ampEmailEnabled = parseBoolean(env.AMP_EMAIL_ENABLED)
  if (nodeEnv === 'production' && (options.jwt || options.ai)) {
    if (env.KRIKBUZZ_TEST === '1')
      throw new Error('Test mode is disabled in production')
    for (const key of [
      'JWT_SECRET',
      'GEMINI_API_KEY',
      'GEMINI_MODEL',
      'GROQ_API_KEY',
      'GROQ_MODEL',
      'BREVO_API_KEY',
      'GOOGLE_OAUTH_CLIENT_ID',
    ]) {
      if (env[key]?.includes('replace-me'))
        throw new Error('Replace placeholder for ' + key)
    }
  }
  let jwtSecret: string | undefined
  if (options.jwt) {
    jwtSecret = env.JWT_SECRET
    if (!jwtSecret || jwtSecret.length < 32)
      throw new Error('JWT_SECRET must contain at least 32 bytes')
  }

  const aiProvider = defaults.AI_PROVIDER
  const aiFallbackProvider = defaults.AI_FALLBACK_PROVIDER
  if (options.ai) {
    if (aiProvider === 'gemini' && (!env.GEMINI_MODEL || !env.GEMINI_API_KEY))
      throw new Error('Gemini model and API key are required')
    if (aiProvider === 'groq' && (!env.GROQ_MODEL || !env.GROQ_API_KEY))
      throw new Error('Groq model and API key are required')
    if (
      aiFallbackProvider !== 'none' &&
      aiFallbackProvider !== aiProvider &&
      aiFallbackProvider === 'gemini' &&
      (!env.GEMINI_MODEL || !env.GEMINI_API_KEY)
    )
      throw new Error('Gemini fallback model and API key are required')
    if (
      aiFallbackProvider !== 'none' &&
      aiFallbackProvider !== aiProvider &&
      aiFallbackProvider === 'groq' &&
      (!env.GROQ_MODEL || !env.GROQ_API_KEY)
    )
      throw new Error('Groq fallback model and API key are required')
  }

  if (options.owner && !env.OWNER_EMAIL)
    throw new Error('OWNER_EMAIL is required')
  if (options.brevo) {
    if (!env.BREVO_API_KEY || !env.BREVO_SENDER_EMAIL)
      throw new Error('Brevo API key and sender email are required')
  }
  if (
    ampEmailEnabled &&
    (!env.BREVO_SENDER_EMAIL ||
      !env.BREVO_SMTP_LOGIN ||
      !env.BREVO_SMTP_PASSWORD)
  )
    throw new Error(
      'Gmail AMP email requires BREVO_SENDER_EMAIL, BREVO_SMTP_LOGIN, and BREVO_SMTP_PASSWORD',
    )

  return {
    NODE_ENV: nodeEnv,
    TRUST_PROXY: parseBoolean(env.TRUST_PROXY),
    JWT_SECRET: jwtSecret,
    API_PORT: env.KRIKBUZZ_TEST === '1' ? parseTestPort(env.API_PORT) : 4000,
    WEB_ORIGIN:
      nodeEnv === 'production'
        ? 'https://krikbuzzlive.nabinbera.in'
        : 'http://localhost:5173',
    SIMULATOR_INTERVAL_MS: defaults.SIMULATOR_INTERVAL_MS,
    SIMULATOR_ENABLED:
      env.KRIKBUZZ_TEST === '1'
        ? parseBoolean(env.SIMULATOR_ENABLED, true)
        : defaults.SIMULATOR_ENABLED,
    VAPID_PUBLIC_KEY: env.VAPID_PUBLIC_KEY,
    VAPID_PRIVATE_KEY: env.VAPID_PRIVATE_KEY,
    VAPID_SUBJECT: env.VAPID_SUBJECT,
    BREVO_API_KEY: env.BREVO_API_KEY,
    BREVO_SENDER_EMAIL: env.BREVO_SENDER_EMAIL,
    BREVO_SENDER_NAME: env.BREVO_SENDER_NAME || 'Krikbuzz Live',
    AMP_EMAIL_ENABLED: ampEmailEnabled,
    BREVO_SMTP_HOST: env.BREVO_SMTP_HOST || 'smtp-relay.brevo.com',
    BREVO_SMTP_PORT: parseSmtpPort(env.BREVO_SMTP_PORT),
    BREVO_SMTP_LOGIN: env.BREVO_SMTP_LOGIN,
    BREVO_SMTP_PASSWORD: env.BREVO_SMTP_PASSWORD,
    OWNER_EMAIL: env.OWNER_EMAIL,
    GOOGLE_OAUTH_CLIENT_ID: env.GOOGLE_OAUTH_CLIENT_ID,
    GOOGLE_OAUTH_CLIENT_SECRET: env.GOOGLE_OAUTH_CLIENT_SECRET,
    GEMINI_MODEL: env.GEMINI_MODEL,
    GEMINI_API_KEY: env.GEMINI_API_KEY,
    GEMINI_REQUESTS_PER_MINUTE: defaults.GEMINI_REQUESTS_PER_MINUTE,
    AI_PROVIDER: aiProvider,
    AI_FALLBACK_PROVIDER: aiFallbackProvider,
    AI_REQUEST_TIMEOUT_MS: defaults.AI_REQUEST_TIMEOUT_MS,
    AI_PROVIDER_RETRIES: defaults.AI_PROVIDER_RETRIES,
    GROQ_MODEL: env.GROQ_MODEL,
    GROQ_API_KEY: env.GROQ_API_KEY,
    GROQ_REQUESTS_PER_MINUTE: defaults.GROQ_REQUESTS_PER_MINUTE,
  }
}
