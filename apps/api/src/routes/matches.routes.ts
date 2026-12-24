import {
  pushConfig,
  subscribe,
  unsubscribe,
} from '../controllers/push.controller'
import { Router } from 'express'
import { HttpError, sql } from '@krikbuzz/database'
import {
  ask,
  aiUsage,
  balls,
  chat,
  chatHistory,
  commentary,
  health,
  leaderboard,
  listMatches,
  me,
  prediction,
  simulate,
} from '../controllers/matches.controller'

export const matchesRouter = Router()
matchesRouter.get('/health', health)
matchesRouter.get('/matches', listMatches)
matchesRouter.get('/me', me)
matchesRouter.get('/admin/ai-usage', aiUsage)
matchesRouter.param('id', async (_req, _res, next, id) => {
  if (!(await sql`select id from matches where id=${id}`).length)
    throw new HttpError(404, 'Unknown match')
  next()
})
matchesRouter.get('/matches/:id/commentary', commentary)
matchesRouter.get('/matches/:id/balls', balls)
matchesRouter.post('/matches/:id/simulate', simulate)
matchesRouter.post('/matches/:id/predictions', prediction)
matchesRouter.get('/matches/:id/leaderboard', leaderboard)
matchesRouter.get('/matches/:id/chat', chatHistory)
matchesRouter.post('/matches/:id/chat', chat)
matchesRouter.post('/matches/:id/ask', ask)

matchesRouter.get('/push/config', pushConfig)
matchesRouter.post('/matches/:id/push', subscribe)
matchesRouter.delete('/matches/:id/push', unsubscribe)
