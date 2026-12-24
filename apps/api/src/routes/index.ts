import { sql } from '@krikbuzz/database'
import { redis } from '../runtime'
import { Router } from 'express'
import { authRouter } from './auth.routes'
import { matchesRouter } from './matches.routes'

export const apiRouter = Router()
apiRouter.get('/ready', async (_req, res) => {
  try {
    const [rows, pong] = await Promise.all([
      sql`select 1 from matches where id='demo'`,
      redis.ping(),
    ])
    if (rows.length && pong === 'PONG') {
      res.json({ status: 'ready' })
      return
    }
  } catch {
    // Keep dependency details private.
  }
  res.status(503).json({ error: 'Service unavailable' })
})
apiRouter.use('/auth', authRouter)
apiRouter.use(matchesRouter)
