import { readFileSync } from 'node:fs'

function secret(name: 'postgres' | 'redis.conf') {
  let value: string
  try {
    value = readFileSync('/run/secrets/' + name, 'utf8').replace(/\r?\n$/, '')
  } catch {
    throw Error(
      'Missing ' +
        name +
        ' secret. Initialize the container credentials first.',
    )
  }
  if (!value || /[\r\n\0]/.test(value))
    throw Error('Invalid ' + name + ' secret')
  return value
}

function inProduction() {
  const production = process.env.NODE_ENV?.trim().toLowerCase() === 'production'
  if (production && process.env.KRIKBUZZ_TEST === '1')
    throw Error('Test mode is disabled in production')
  return production
}

export function postgresConfig() {
  const production = inProduction()
  return {
    host: production ? 'postgres' : '127.0.0.1',
    port: production ? 5432 : 55432,
    user: 'krikbuzz',
    database: 'krikbuzz',
    password: production ? secret('postgres') : '',
  }
}

export function redisConfig() {
  const production = inProduction()
  if (!production) return { host: '127.0.0.1', port: 56379 }

  const password = /^requirepass ([a-f0-9]{64})$/.exec(
    secret('redis.conf'),
  )?.[1]
  if (!password) throw Error('Invalid Redis secret')
  return {
    host: 'redis',
    port: 6379,
    password,
  }
}
