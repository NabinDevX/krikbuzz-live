import { afterAll, expect, test } from 'bun:test'
import { mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const dir = mkdtempSync(join(tmpdir(), 'krikbuzz-secrets-'))
afterAll(() => rmSync(dir, { recursive: true, force: true }))

function initialize(target: string) {
  const result = Bun.spawnSync(
    ['sh', resolve('docker/init-stores.sh'), target],
    { cwd: dir },
  )
  expect(result.exitCode).toBe(0)
  expect(result.stdout.length).toBe(0)
  const folder = join(
    dir,
    '.secrets',
    'krikbuzz-' + (target === 'local' ? 'live' : target),
  )
  expect(statSync(folder).mode & 0o777).toBe(0o700)
  const pg = readFileSync(join(folder, 'postgres'), 'utf8').trim()
  const redis = readFileSync(join(folder, 'redis.conf'), 'utf8').trim()
  expect(pg).toMatch(/^[0-9a-f]{64}$/)
  expect(redis).toMatch(/^requirepass [0-9a-f]{64}$/)
  return [pg, redis.substring('requirepass '.length)]
}

test('production store credentials are generated and kept stable', () => {
  const first = initialize('production')
  expect(first).toHaveLength(2)
  expect(new Set(first).size).toBe(2)
  expect(first[0]).toMatch(/^[0-9a-f]{64}$/)
  expect(first[1]).toMatch(/^[0-9a-f]{64}$/)
  expect(initialize('production')).toEqual(first)
})
