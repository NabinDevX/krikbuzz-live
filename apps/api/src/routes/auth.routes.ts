import { Router } from 'express'
import {
  decideAdmin,
  getAdminDecision,
  googleConfig,
  login,
  requestAdmin,
  resendAdmin,
  resendSignup,
  signup,
  validateAmpApprovalRequest,
  verifyAdminRequest,
  verifySignup,
} from '../controllers/auth.controller'

import {
  requestCode,
  confirmCode,
  updatePassword,
} from '../controllers/password.controller'

export const authRouter = Router()
authRouter.post('/password/request', requestCode)
authRouter.post('/password/reset', confirmCode)
authRouter.post('/password/change', updatePassword)
authRouter.get('/google/config', googleConfig)
authRouter.post('/signup', signup)
authRouter.post('/signup/verify', verifySignup)
authRouter.post('/signup/resend', resendSignup)
authRouter.post('/login', login)
authRouter.post('/admin/request', requestAdmin)
authRouter.post('/admin/request/verify', verifyAdminRequest)
authRouter.post('/admin/request/resend', resendAdmin)
authRouter.get('/admin/decision/:token', getAdminDecision)
authRouter.post(
  '/admin/decision/:token',
  validateAmpApprovalRequest,
  decideAdmin,
)
