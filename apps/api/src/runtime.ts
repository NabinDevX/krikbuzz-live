import { createLogger } from '@krikbuzz/logger'
import { brevoProvider, mockEmailProvider } from './services/email'
import { loadServerEnv } from '@krikbuzz/env'
import { connect } from '@krikbuzz/redis'

export const serverEnv = loadServerEnv({
  jwt: true,
  ai: process.env.NODE_ENV === 'production',
})
export const secret = new TextEncoder().encode(serverEnv.JWT_SECRET!)
export const origin = serverEnv.WEB_ORIGIN
export const redis = connect()
export const log = createLogger('api')
export const emailProvider =
  process.env.KRIKBUZZ_TEST === '1' ? mockEmailProvider() : brevoProvider()
