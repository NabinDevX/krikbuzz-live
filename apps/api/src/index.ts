import express, { type Request } from 'express'
import helmet from 'helmet'
import cors from 'cors'
import { z } from 'zod'
import { HttpError, sql } from '@krikbuzz/database'
import { ormClient } from './services/auth'
import { redis, log, origin, serverEnv } from './runtime'
import { apiRouter } from './routes'
import { attach } from './socket'

export const app = express()
if (serverEnv.TRUST_PROXY) app.set('trust proxy', 1)
app.use(helmet())
app.use(
  cors((req, callback) => {
    const isAmpDecisionRequest =
      /^\/api\/auth\/admin\/decision\/[^/]+$/.test(req.path) &&
      String(req.query.__amp_source_origin ?? '').toLowerCase() ===
        serverEnv.BREVO_SENDER_EMAIL?.toLowerCase() &&
      (req.method === 'OPTIONS' ||
        (req.is('application/x-www-form-urlencoded') &&
          (!req.get('AMP-Email-Sender') ||
            req.get('AMP-Email-Sender')?.trim().toLowerCase() ===
              serverEnv.BREVO_SENDER_EMAIL?.toLowerCase())))
    callback(null, {
      origin: isAmpDecisionRequest ? (req.get('origin') ?? false) : origin,
    })
  }),
)
app.use(
  express.json({ limit: '8kb' }),
  express.urlencoded({ extended: false, limit: '8kb' }),
)
app.use('/api', apiRouter)
app.use(
  (
    err: any,
    _req: Request,
    res: express.Response,
    _next: express.NextFunction,
  ) => {
    if (res.headersSent) return _next(err)
    const status =
      err instanceof z.ZodError
        ? 400
        : err.code === '23505'
          ? 409
          : (err.status ?? 500)
    log.warn(
      {
        status,
        error: err instanceof Error ? err.message : undefined,
      },
      'Request failed',
    )
    res.status(status).json({
      error:
        err instanceof HttpError
          ? err.message
          : status === 409
            ? 'Already exists'
            : status === 400
              ? 'Invalid request'
              : 'Request failed',
    })
  },
)

export const server = app.listen(serverEnv.API_PORT)
const close = attach(server, origin)

export async function shutdown() {
  close()
  redis.disconnect()
  server.close()
  await Promise.all([sql.end(), ormClient.end()])
}

for (const signal of ['SIGTERM', 'SIGINT'] as const)
  process.once(signal, shutdown)
