import type { NextFunction, Request, Response } from 'express'
import * as contract from '@krikbuzz/contracts'
import { HttpError, sql } from '@krikbuzz/database'
import { emailProvider, redis, serverEnv } from '../runtime'
import { limit } from '../services/rate-limit'
import { createAdminApprovalEmail } from '../services/admin-approval-email'
import {
  authenticatedUser,
  consumeChallenge,
  hmac,
  issueToken,
  setChallenge,
} from '../services/auth'

import { verifyGoogle } from '../services/google'

export function googleConfig(_req: Request, res: Response) {
  res.json({ clientId: serverEnv.GOOGLE_OAUTH_CLIENT_ID || null })
}

async function googleSession(credential: string, res: Response) {
  const { sub, email, name } = await verifyGoogle(
    credential,
    serverEnv.GOOGLE_OAUTH_CLIENT_ID,
  )
  // Only the provider subject can identify an existing account.
  const [existing] =
    await sql`select id,name,role,auth_version from users where google_sub=${sub}`
  let user = existing
  if (!user) {
    const [created] =
      await sql`insert into users(normalized_email,name,google_sub,email_verified,role)
   values(${email},${name},${sub},true,'fan') on conflict do nothing returning id,name,role,auth_version`
    user =
      created ??
      (
        await sql`select id,name,role,auth_version from users where google_sub=${sub}`
      )[0]
  }
  if (!user)
    throw new HttpError(
      409,
      'Email already registered. Use your original sign-in method.',
    )
  res.json({
    token: await issueToken(user.id, user.auth_version),
    user: { id: user.id, name: user.name, role: user.role },
  })
}

export async function sendOtp(emailAddress: string, code: string) {
  await emailProvider.send({
    to: emailAddress,
    subject: 'Your Krikbuzz Live verification code',
    html: `<h1>Krikbuzz Live</h1><p>Your verification code is:</p><p style="font-size:32px;font-weight:bold">${code}</p><p>This code expires in 5 minutes.</p>`,
    text: `Your Krikbuzz Live verification code is ${code}. It expires in 5 minutes.`,
  })
}

export async function signup(req: Request, res: Response) {
  await limit('auth:signup:' + req.ip, 60000, 20)
  const credentials = contract.signup.parse(req.body)
  if ('credential' in credentials)
    return googleSession(credentials.credential, res)
  const { email, password, name, verification } = credentials
  if ((await sql`select id from users where normalized_email=${email}`).length)
    throw new HttpError(409, 'Email already registered')
  await limit('auth:signup-email:' + email, 60000, 5)
  const passwordHash = await Bun.password.hash(password, {
    algorithm: 'argon2id',
  })
  if (verification !== 'otp') {
    const [user] =
      await sql`insert into users(normalized_email,password_hash,name,role,email_verified)
       values(${email},${passwordHash},${name},'fan',false) returning id,name,role,auth_version`
    res.json({
      token: await issueToken(user!.id),
      user: { id: user!.id, name: user!.name, role: user!.role },
    })
    return
  }
  await sendOtp(
    email,
    await setChallenge('signup', email, { name, passwordHash }),
  )
  res.status(202).json({ status: 'otp_required', expiresInSeconds: 300 })
}

export async function verifySignup(req: Request, res: Response) {
  const { email, otp: code } = contract.otp.parse(req.body)
  const challenge = await consumeChallenge('signup', email, code)
  if (challenge.userId) {
    const { id } = await authenticatedUser(req)
    if (id !== challenge.userId)
      throw new HttpError(
        403,
        'Sign in with the account requesting verification',
      )
    const [user] =
      await sql`update users set email_verified=true where id=${id} and normalized_email=${email} and role='fan' returning id,name,role,auth_version`
    if (!user) throw new HttpError(409, 'Verification no longer available')
    res.json({
      token: await issueToken(id, user.auth_version),
      user: { id, name: user.name, role: user.role },
    })
    return
  }
  const [account] =
    await sql`insert into users(normalized_email,password_hash,name,role,email_verified) values(${email},${challenge.passwordHash as string},${challenge.name as string},'fan',true) on conflict(normalized_email) do nothing returning id,name,role,auth_version`
  if (!account) throw new HttpError(409, 'Email already registered')
  const user = { id: account.id, name: account.name, role: account.role }
  res.json({ token: await issueToken(user.id), user })
}

export async function resendSignup(req: Request, res: Response) {
  await limit('auth:resend:' + req.ip, 60000, 5)
  const { email } = contract.otpResend.parse(req.body)
  if (req.headers.authorization) {
    const { id } = await authenticatedUser(req)
    const [account] =
      await sql`select id from users where id=${id} and normalized_email=${email} and role='fan' and not email_verified`
    if (!account)
      throw new HttpError(409, 'Use your own unverified account email.')
    await sendOtp(email, await setChallenge('signup', email, { userId: id }))
    res.json({ status: 'sent', expiresInSeconds: 300 })
    return
  }
  const key = `krikbuzz:otp:signup:${hmac(email)}`
  const raw = await redis.get(key)
  if (!raw) throw new HttpError(410, 'OTP expired or invalid')
  const challenge = JSON.parse(raw)
  if (challenge.userId) throw new HttpError(401, 'Sign in to resend this code')
  await sendOtp(
    email,
    await setChallenge('signup', email, {
      name: challenge.name,
      passwordHash: challenge.passwordHash,
    }),
  )
  res.json({ status: 'sent', expiresInSeconds: 300 })
}

export async function login(req: Request, res: Response) {
  await limit('auth:login:' + req.ip, 60000, 20)
  const credentials = contract.login.parse(req.body)
  if ('credential' in credentials)
    return googleSession(credentials.credential, res)
  const { email, password } = credentials
  const [row] = await sql`select * from users where normalized_email=${email}`
  if (
    !row ||
    !row.password_hash ||
    (row.role === 'admin' && !row.email_verified) ||
    !(await Bun.password.verify(password, row.password_hash))
  )
    throw new HttpError(401, 'Invalid credentials')
  const user = { id: row.id, name: row.name, role: row.role }
  res.json({ token: await issueToken(user.id, row.auth_version), user })
}

export async function requestAdmin(req: Request, res: Response) {
  await limit('auth:admin-request:' + req.ip, 60000, 10)
  const { email, password, name } = contract.adminRequest.parse(req.body)
  if ((await sql`select id from users where normalized_email=${email}`).length)
    throw new HttpError(409, 'Email is already associated with an account')
  const passwordHash = await Bun.password.hash(password, {
    algorithm: 'argon2id',
  })
  await sendOtp(
    email,
    await setChallenge('admin', email, { name, passwordHash }),
  )
  res.status(202).json({ status: 'otp_required', expiresInSeconds: 300 })
}

export async function verifyAdminRequest(req: Request, res: Response) {
  const { email, otp: code } = contract.otp.parse(req.body)
  const challenge = await consumeChallenge('admin', email, code)
  const owner = serverEnv.OWNER_EMAIL
  if (!owner) throw new HttpError(503, 'Owner approval email is not configured')
  const approvalToken =
    crypto.randomUUID().replaceAll('-', '') +
    crypto.randomUUID().replaceAll('-', '')
  const approvalHash = hmac(approvalToken)
  const [request] =
    await sql`insert into administrator_requests(name,normalized_email,password_hash,status,approval_token_hash,expires_at) values(${challenge.name as string},${email},${challenge.passwordHash as string},'pending',${approvalHash},clock_timestamp()+interval '24 hours') on conflict(normalized_email) do update set name=excluded.name,status='pending',password_hash=excluded.password_hash,approval_token_hash=excluded.approval_token_hash,expires_at=excluded.expires_at where administrator_requests.status='rejected' or administrator_requests.status='expired' or administrator_requests.expires_at<=clock_timestamp() returning id`
  if (!request)
    throw new HttpError(409, 'An administrator request already exists')
  try {
    const message = createAdminApprovalEmail({
      name: challenge.name as string,
      email,
      token: approvalToken,
      webOrigin: serverEnv.WEB_ORIGIN,
      senderEmail: serverEnv.BREVO_SENDER_EMAIL!,
    })
    await emailProvider.send({
      to: owner,
      subject: 'Administrator request for Krikbuzz Live',
      ...message,
    })
  } catch (error) {
    await sql`update administrator_requests set status='expired',password_hash='REVOKED',approval_token_hash=null,expires_at=clock_timestamp() where id=${request.id} and status='pending' and approval_token_hash=${approvalHash}`
    throw error
  }
  res.status(202).json({ status: 'pending_owner_approval' })
}

export function validateAmpApprovalRequest(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  if (!req.is('application/x-www-form-urlencoded')) return next()
  const allowedSender = serverEnv.BREVO_SENDER_EMAIL?.toLowerCase()
  const requestSender = req.get('AMP-Email-Sender')?.trim().toLowerCase()
  if (
    !allowedSender ||
    (requestSender && requestSender !== allowedSender) ||
    String(req.query.__amp_source_origin ?? '').toLowerCase() !== allowedSender
  )
    return next(new HttpError(403, 'Invalid email approval request'))
  req.body.confirmed = req.body.confirmed === 'true'
  res.set('AMP-Email-Allow-Sender', serverEnv.BREVO_SENDER_EMAIL!)
  res.set('AMP-Access-Control-Allow-Source-Origin', allowedSender)
  res.set(
    'Access-Control-Expose-Headers',
    'AMP-Access-Control-Allow-Source-Origin',
  )
  next()
}

export async function resendAdmin(req: Request, res: Response) {
  await limit('auth:admin-resend:' + req.ip, 60000, 5)
  const { email } = contract.otpResend.parse(req.body)
  const raw = await redis.get(`krikbuzz:otp:admin:${hmac(email)}`)
  if (!raw) throw new HttpError(410, 'OTP expired or invalid')
  const challenge = JSON.parse(raw)
  await sendOtp(
    email,
    await setChallenge('admin', email, {
      name: challenge.name,
      passwordHash: challenge.passwordHash,
    }),
  )
  res.json({ status: 'sent', expiresInSeconds: 300 })
}

export async function getAdminDecision(req: Request, res: Response) {
  const hash = hmac(String(req.params.token))
  const [request] =
    await sql`select id,name,normalized_email,status,expires_at from administrator_requests where approval_token_hash=${hash} limit 1`
  if (!request) throw new HttpError(404, 'Approval request not found')
  if (
    request.status !== 'pending' ||
    new Date(request.expires_at).getTime() <= Date.now()
  )
    throw new HttpError(410, 'Approval request expired or already processed')
  res.json({
    status: 'pending',
    name: request.name,
    email: request.normalized_email,
  })
}

export async function decideAdmin(req: Request, res: Response) {
  const { decision, confirmed } = contract.approvalDecision.parse(req.body)
  if (!confirmed) throw new HttpError(400, 'Explicit confirmation required')
  const hash = hmac(String(req.params.token))
  const recipient = await sql.begin(async (tx) => {
    const [request] =
      await tx`select * from administrator_requests where approval_token_hash=${hash} for update`
    if (!request) throw new HttpError(404, 'Approval request not found')
    if (request.status !== 'pending')
      throw new HttpError(409, 'Approval request already processed')
    if (new Date(request.expires_at).getTime() <= Date.now())
      throw new HttpError(410, 'Approval request expired')
    if (decision === 'accept') {
      if (
        (
          await tx`select id from users where normalized_email=${request.normalized_email}`
        ).length
      )
        throw new HttpError(409, 'Email is already associated with an account')
      await tx`insert into users(normalized_email,password_hash,name,role,email_verified) values(${request.normalized_email},${request.password_hash},${request.name},'admin',true)`
      await tx`update administrator_requests set status='approved',approval_token_hash=null,password_hash='REVOKED',decided_at=clock_timestamp() where id=${request.id}`
    } else {
      await tx`update administrator_requests set status='rejected',approval_token_hash=null,password_hash='REVOKED',decided_at=clock_timestamp() where id=${request.id}`
    }
    return String(request.normalized_email)
  })
  if (decision === 'accept') {
    await emailProvider.send({
      to: recipient,
      subject: 'Administrator access approved',
      html: '<h1>Krikbuzz Live</h1><p>Your administrator access request was approved. You can now sign in.</p>',
      text: 'Your Krikbuzz Live administrator access request was approved. You can now sign in.',
    })
  } else {
    const requestUrl = new URL(
      '/admin/request',
      serverEnv.WEB_ORIGIN,
    ).toString()
    await emailProvider.send({
      to: recipient,
      subject: 'Administrator access request update',
      html: `<h1>Krikbuzz Live</h1><p>Your administrator access request was rejected.</p><p>If you still need access, you can submit a new request with the same email address.</p><p><a href="${requestUrl}">Request administrator access again</a></p>`,
      text: `Your Krikbuzz Live administrator access request was rejected.\n\nIf you still need access, submit a new request with the same email address: ${requestUrl}`,
    })
  }
  res.json({ status: decision === 'accept' ? 'approved' : 'rejected' })
}
