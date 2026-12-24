import type { Request, Response } from 'express'
import { HttpError, sql } from '@krikbuzz/database'
import { changePassword, otpResend, resetPassword } from '@krikbuzz/contracts'
import { limit } from '../services/rate-limit'
import { log } from '../runtime'
import {
  authenticatedUser,
  consumeChallenge,
  setChallenge,
  hmac,
} from '../services/auth'
import { sendOtp } from './auth.controller'

// A Google-only user must also prove possession of their current session.
export async function requestCode(req: Request, res: Response) {
  await limit('password:request:' + req.ip, 60000, 5)
  const { email } = otpResend.parse(req.body)
  const user = req.headers.authorization ? await authenticatedUser(req) : null
  const [account] =
    await sql`select id,auth_version,password_hash is null as needs_session from users where normalized_email=${email}`
  if (user && user.id !== account?.id)
    throw new HttpError(403, 'Use your own account email')
  // Equal public response for unknown accounts and repeated requests.
  res.status(202).json({ status: 'accepted' })
  if (!account || (account.needs_session && !user)) return
  try {
    const code = await setChallenge('password', email, {
      userId: account.id,
      version: account.auth_version,
    })
    await sendOtp(email, code)
  } catch (error) {
    if (!(error instanceof HttpError && error.status === 429))
      log.warn({}, 'Password code delivery failed')
  }
}

async function savePassword(
  id: string,
  version: number,
  password: string,
  verified: boolean,
) {
  const hash = await Bun.password.hash(password, { algorithm: 'argon2id' })
  const rows =
    await sql`update users set password_hash=${hash}, auth_version=auth_version+1, email_verified=email_verified or ${verified}
    where id=${id} and auth_version=${version} returning id`
  if (!rows.length)
    throw new HttpError(409, 'Account changed. Please try again.')
}

export async function confirmCode(req: Request, res: Response) {
  await limit('password:confirm:' + req.ip, 60000, 15)
  const { email, otp, password } = resetPassword.parse(req.body)
  const user = req.headers.authorization ? await authenticatedUser(req) : null
  const [account] =
    await sql`select id,role,auth_version,password_hash is null as needs_session from users where normalized_email=${email}`
  const challenge = await consumeChallenge('password', email, otp)
  if (
    !account ||
    account.id !== challenge.userId ||
    account.auth_version !== challenge.version ||
    ((account.needs_session || user) && user?.id !== account.id)
  )
    throw new HttpError(410, 'Code expired or invalid')
  if (account.role === 'admin' && password.length < 12)
    throw new HttpError(
      400,
      'Request a new code and use at least 12 characters',
    )
  await savePassword(account.id, account.auth_version, password, true)
  res.sendStatus(204)
}

export async function updatePassword(req: Request, res: Response) {
  const { id } = await authenticatedUser(req)
  await limit('password:change:' + hmac(id), 60000, 5)
  const { currentPassword, password } = changePassword.parse(req.body)
  const [account] =
    await sql`select password_hash,auth_version,role from users where id=${id}`
  if (
    !account?.password_hash ||
    !(await Bun.password.verify(currentPassword, account.password_hash))
  )
    throw new HttpError(422, 'Current password is incorrect')
  if (account.role === 'admin' && password.length < 12)
    throw new HttpError(400, 'Use at least 12 characters')
  await savePassword(id, account.auth_version, password, false)
  res.sendStatus(204)
}
