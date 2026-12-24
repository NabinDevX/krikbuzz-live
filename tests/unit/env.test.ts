import { expect, test } from 'bun:test'
import {
  loadServerEnv,
  parseBoolean,
  postgresConfig,
  redisConfig,
} from '../../packages/env/src/index'

test('parses explicit boolean values', () => {
  expect(parseBoolean('false', true)).toBe(false)
  expect(parseBoolean('0', true)).toBe(false)
  expect(parseBoolean('true', false)).toBe(true)
  expect(parseBoolean('yes', false)).toBe(true)
  expect(parseBoolean(undefined, true)).toBe(true)
  expect(() => parseBoolean('sometimes')).toThrow()
})

test('validates NODE_ENV and defaults to development', () => {
  const previous = process.env.NODE_ENV
  try {
    delete process.env.NODE_ENV
    expect(loadServerEnv().NODE_ENV).toBe('development')
    process.env.NODE_ENV = 'production'
    expect(loadServerEnv().NODE_ENV).toBe('production')
    process.env.NODE_ENV = 'prod'
    expect(() => loadServerEnv()).toThrow(
      'NODE_ENV must be development, test, or production',
    )
  } finally {
    if (previous === undefined) delete process.env.NODE_ENV
    else process.env.NODE_ENV = previous
  }
})

test('test mode cannot use either production database', () => {
  const before = {
    NODE_ENV: process.env.NODE_ENV,
    KRIKBUZZ_TEST: process.env.KRIKBUZZ_TEST,
  }
  try {
    process.env.NODE_ENV = 'production'
    process.env.KRIKBUZZ_TEST = '1'
    expect(postgresConfig).toThrow('Test mode')
    expect(redisConfig).toThrow('Test mode')
  } finally {
    for (const [key, value] of Object.entries(before)) {
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    }
  }
})

test('local stores use loopback without database credentials', () => {
  const before = {
    NODE_ENV: process.env.NODE_ENV,
    KRIKBUZZ_TEST: process.env.KRIKBUZZ_TEST,
  }
  try {
    process.env.NODE_ENV = 'development'
    delete process.env.KRIKBUZZ_TEST
    expect(postgresConfig()).toEqual({
      host: '127.0.0.1',
      port: 55432,
      user: 'krikbuzz',
      database: 'krikbuzz',
      password: '',
    })
    expect(redisConfig()).toEqual({ host: '127.0.0.1', port: 56379 })
  } finally {
    for (const [key, value] of Object.entries(before)) {
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    }
  }
})

test('application ports and local origin are fixed outside test mode', () => {
  const before = {
    NODE_ENV: process.env.NODE_ENV,
    KRIKBUZZ_TEST: process.env.KRIKBUZZ_TEST,
    API_PORT: process.env.API_PORT,
    API_ORIGIN: process.env.API_ORIGIN,
    WEB_ORIGIN: process.env.WEB_ORIGIN,
  }
  try {
    process.env.NODE_ENV = 'development'
    delete process.env.KRIKBUZZ_TEST
    process.env.API_PORT = '8000'
    process.env.API_ORIGIN = 'http://localhost:8000'
    process.env.WEB_ORIGIN = 'https://unexpected.example'
    const env = loadServerEnv()
    expect(env.API_PORT).toBe(4000)
    expect(env.WEB_ORIGIN).toBe('http://localhost:5173')
    expect('API_ORIGIN' in env).toBe(false)
  } finally {
    for (const [key, value] of Object.entries(before)) {
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    }
  }
})

test('loads optional Google OAuth values into server environment only', () => {
  const previousClientId = process.env.GOOGLE_OAUTH_CLIENT_ID
  const previousClientSecret = process.env.GOOGLE_OAUTH_CLIENT_SECRET
  process.env.GOOGLE_OAUTH_CLIENT_ID = 'test-client-id'
  process.env.GOOGLE_OAUTH_CLIENT_SECRET = 'test-server-secret'

  try {
    const env = loadServerEnv()
    expect(env.GOOGLE_OAUTH_CLIENT_ID).toBe('test-client-id')
    expect(env.GOOGLE_OAUTH_CLIENT_SECRET).toBe('test-server-secret')
  } finally {
    if (previousClientId === undefined) {
      delete process.env.GOOGLE_OAUTH_CLIENT_ID
    } else {
      process.env.GOOGLE_OAUTH_CLIENT_ID = previousClientId
    }
    if (previousClientSecret === undefined) {
      delete process.env.GOOGLE_OAUTH_CLIENT_SECRET
    } else {
      process.env.GOOGLE_OAUTH_CLIENT_SECRET = previousClientSecret
    }
  }
})

test('requires provider credentials and hardcodes simulator and AI settings', () => {
  const keys = [
    'AI_PROVIDER',
    'AI_FALLBACK_PROVIDER',
    'AI_REQUEST_TIMEOUT_MS',
    'AI_PROVIDER_RETRIES',
    'SIMULATOR_INTERVAL_MS',
    'SIMULATOR_ENABLED',
    'GEMINI_MODEL',
    'GEMINI_API_KEY',
    'GEMINI_REQUESTS_PER_MINUTE',
    'GROQ_MODEL',
    'GROQ_API_KEY',
    'GROQ_REQUESTS_PER_MINUTE',
  ] as const
  const previous = Object.fromEntries(
    keys.map((key) => [key, process.env[key]]),
  )

  try {
    process.env.AI_PROVIDER = 'groq'
    process.env.AI_FALLBACK_PROVIDER = 'none'
    process.env.GEMINI_MODEL = 'test-gemini'
    process.env.GEMINI_API_KEY = 'test-gemini-key'
    process.env.GROQ_MODEL = 'test-groq'
    delete process.env.GROQ_API_KEY
    expect(() => loadServerEnv({ ai: true })).toThrow(
      'Groq fallback model and API key are required',
    )

    process.env.GROQ_API_KEY = 'test-groq-key'
    process.env.GEMINI_REQUESTS_PER_MINUTE = '0'
    process.env.GROQ_REQUESTS_PER_MINUTE = '0'
    process.env.AI_REQUEST_TIMEOUT_MS = '1'
    process.env.AI_PROVIDER_RETRIES = '0'
    process.env.SIMULATOR_INTERVAL_MS = '50'
    process.env.SIMULATOR_ENABLED = 'false'
    const env = loadServerEnv({ ai: true })
    expect(env.AI_PROVIDER).toBe('gemini')
    expect(env.AI_FALLBACK_PROVIDER).toBe('groq')
    expect(env.AI_REQUEST_TIMEOUT_MS).toBe(10000)
    expect(env.AI_PROVIDER_RETRIES).toBe(2)
    expect(env.GEMINI_REQUESTS_PER_MINUTE).toBe(30)
    expect(env.GROQ_REQUESTS_PER_MINUTE).toBe(30)
    expect(env.SIMULATOR_INTERVAL_MS).toBe(2500)
    expect(env.SIMULATOR_ENABLED).toBe(process.env.KRIKBUZZ_TEST !== '1')
  } finally {
    for (const key of keys) {
      const value = previous[key]
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    }
  }
})

test('production uses the configured code origin and rejects example secrets', () => {
  const keys = [
    'NODE_ENV',
    'WEB_ORIGIN',
    'JWT_SECRET',
    'KRIKBUZZ_TEST',
  ] as const
  const old = { ...process.env }
  try {
    process.env.NODE_ENV = 'production'
    process.env.KRIKBUZZ_TEST = '1'
    expect(() => loadServerEnv({ jwt: true })).toThrow('Test mode')
    delete process.env.KRIKBUZZ_TEST
    process.env.WEB_ORIGIN = 'http://example.org'
    process.env.JWT_SECRET = 'a'.repeat(32)
    expect(loadServerEnv({ jwt: true }).WEB_ORIGIN).toBe(
      'https://krikbuzzlive.nabinbera.in',
    )
    process.env.JWT_SECRET = 'replace-me-' + 'a'.repeat(32)
    expect(() => loadServerEnv({ jwt: true })).toThrow('Replace placeholder')
  } finally {
    for (const key of keys) {
      if (old[key] === undefined) delete process.env[key]
      else process.env[key] = old[key]
    }
  }
})
