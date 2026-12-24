import { z } from 'zod'
export const email = z.string().trim().toLowerCase().pipe(z.email())
const passwordLogin = z.strictObject({
  email,
  password: z.string().min(1).max(256),
})
const passwordSignup = passwordLogin
  .extend({
    password: z.string().min(8).max(256),
    name: z.string().trim().min(1).max(80),
  })
  .strict()
const google = z.strictObject({
  provider: z.literal('google').optional(),
  credential: z.string().min(1).max(7000),
})
export const login = z.union([passwordLogin, google])
export const signup = z.union([
  passwordSignup.extend({ verification: z.literal('otp').optional() }),
  google,
])
export const prediction = z.object({
  innings: z.number().int().positive(),
  over: z.number().int().min(1).max(20),
  bucket: z.enum(['0-5', '6-10', '11+']),
})
export const since = z.coerce.number().int().min(0).max(Number.MAX_SAFE_INTEGER)
export const chat = z.object({ text: z.string().trim().min(1).max(500) })
export const ask = z.object({ question: z.string().trim().min(1).max(500) })

export const otp = z.object({
  email,
  otp: z.string().regex(/^\d{6}$/),
})
export const resetPassword = otp
  .extend({ password: passwordSignup.shape.password })
  .strict()
export const changePassword = z.strictObject({
  currentPassword: passwordLogin.shape.password,
  password: passwordSignup.shape.password,
})
export const otpResend = z.object({ email })
export const adminRequest = passwordSignup.extend({
  password: z.string().min(12).max(256),
})
export const approvalDecision = z.object({
  decision: z.enum(['accept', 'reject']),
  confirmed: z.literal(true),
})
