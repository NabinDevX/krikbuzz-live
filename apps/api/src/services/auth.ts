import { eq } from 'drizzle-orm'
import { SignJWT, jwtVerify } from 'jose'
import type { Request } from 'express'
import { orm, ormClient, users } from '../../../../packages/database/src/orm'
import { HttpError } from '@krikbuzz/database'
import { redis, secret, serverEnv } from '../runtime'

export function hmac(value: string) {
  return new Bun.CryptoHasher('sha256', serverEnv.JWT_SECRET!)
    .update(value)
    .digest('hex')
}

export function createOtp() {
  return String(
    crypto.getRandomValues(new Uint32Array(1))[0] % 1000000,
  ).padStart(6, '0')
}

export async function setChallenge(
  kind: 'signup' | 'admin' | 'password',
  email: string,
  value: Record<string, unknown>,
) {
  const key = `krikbuzz:otp:${kind}:${hmac(email)}`
  const resend = `krikbuzz:otp:resend:${kind}:${hmac(email)}`
  if (!(await redis.set(resend, '1', 'EX', 60, 'NX')))
    throw new HttpError(429, 'OTP resend cooldown')
  const code = createOtp()
  await redis
    .multi()
    .del(key)
    .set(
      key,
      JSON.stringify({ ...value, otpHash: hmac(code), attempts: 0 }),
      'EX',
      300,
    )
    .exec()
  return code
}

export async function consumeChallenge(
  kind: 'signup' | 'admin' | 'password',
  email: string,
  code: string,
) {
  const key = `krikbuzz:otp:${kind}:${hmac(email)}`
  const result = (await redis.eval(
    `local raw=redis.call('GET',KEYS[1])
if not raw then return {-1,''} end
local challenge=cjson.decode(raw)
if tonumber(challenge.attempts)>=5 then redis.call('DEL',KEYS[1]); return {-3,''} end
if challenge.otpHash~=ARGV[1] then
 challenge.attempts=tonumber(challenge.attempts)+1
 local ttl=redis.call('PTTL',KEYS[1])
 if ttl>0 then redis.call('SET',KEYS[1],cjson.encode(challenge),'PX',ttl) else redis.call('DEL',KEYS[1]) end
 return {-2,''}
end
redis.call('DEL',KEYS[1])
return {1,raw}`,
    1,
    key,
    hmac(code),
  )) as [number, string]
  const status = Number(result[0])
  if (status === -1) throw new HttpError(410, 'OTP expired or invalid')
  if (status === -3) throw new HttpError(429, 'Maximum OTP attempts exceeded')
  if (status === -2) throw new HttpError(422, 'Invalid OTP')
  return JSON.parse(result[1]) as Record<string, unknown>
}

export async function issueToken(id: string, version = 0) {
  return new SignJWT({ version })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(id)
    .setIssuer('krikbuzz')
    .setIssuedAt()
    .setExpirationTime('24h')
    .sign(secret)
}

export async function authenticatedUser(req: Request) {
  let id: string | undefined
  let version: unknown
  try {
    const token = /^Bearer (\S+)$/.exec(req.headers.authorization ?? '')?.[1]
    const claims = (
      await jwtVerify(token ?? '', secret, {
        algorithms: ['HS256'],
        issuer: 'krikbuzz',
      })
    ).payload
    id = claims.sub
    version = claims.version ?? 0
  } catch {
    throw new HttpError(401, 'Authentication required')
  }
  if (!id) throw new HttpError(401, 'Authentication required')
  const [user] = await orm
    .select({
      id: users.id,
      name: users.name,
      role: users.role,
      authVersion: users.authVersion,
    })
    .from(users)
    .where(eq(users.id, id))
  if (!user || user.authVersion !== version)
    throw new HttpError(401, 'Session expired')
  return { id: user.id, name: user.name, role: user.role }
}

export { ormClient }
