import { allowed } from '@krikbuzz/redis'
import { HttpError } from '@krikbuzz/database'
import { redis } from '../runtime'

export async function limit(key: string, ms: number, count: number) {
  try {
    if (!(await allowed(redis, key, ms, count)))
      throw new HttpError(429, 'Rate limited')
  } catch (error) {
    if (error instanceof HttpError) throw error
    throw new HttpError(503, 'Rate limiter unavailable')
  }
}
