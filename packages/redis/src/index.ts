import Redis from 'ioredis'
import { createLogger } from '@krikbuzz/logger'
import { redisConfig } from '@krikbuzz/env'
const log = createLogger('redis')
export function connect() {
  const redis = new Redis({
    ...redisConfig(),
    maxRetriesPerRequest: 1,
    connectTimeout: 3000,
    enableOfflineQueue: false,
  })
  redis.on('error', (err) => log.error({ err }, 'Redis connection unavailable'))
  return redis
}
const slidingWindow = `
local clock=redis.call('TIME')
local now=clock[1]*1000+math.floor(clock[2]/1000)
redis.call('ZREMRANGEBYSCORE',KEYS[1],'-inf',now-ARGV[1])
if redis.call('ZCARD',KEYS[1])>=tonumber(ARGV[2]) then return 0 end
redis.call('ZADD',KEYS[1],now,ARGV[3])
redis.call('PEXPIRE',KEYS[1],ARGV[1])
return 1`
export async function allowed(
  redis: Redis,
  key: string,
  window: number,
  limit: number,
) {
  return (
    Number(
      await redis.eval(
        slidingWindow,
        1,
        'krikbuzz:limit:' + key,
        window,
        limit,
        crypto.randomUUID(),
      ),
    ) === 1
  )
}
