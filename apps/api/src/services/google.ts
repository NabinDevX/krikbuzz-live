import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from 'jose'
import { email } from '@krikbuzz/contracts'
import { HttpError } from '@krikbuzz/database'

const googleKeys = createRemoteJWKSet(
  new URL('https://www.googleapis.com/oauth2/v3/certs'),
)

export async function verifyGoogle(
  credential: string,
  clientId: string | undefined,
  keys: JWTVerifyGetKey = googleKeys,
) {
  if (!clientId) throw new HttpError(503, 'Google sign-in is unavailable')
  try {
    const { payload } = await jwtVerify(credential, keys, {
      issuer: ['https://accounts.google.com', 'accounts.google.com'],
      audience: clientId,
      algorithms: ['RS256'],
      requiredClaims: ['exp', 'sub', 'iat'],
    })
    if (
      !payload.sub ||
      payload.email_verified !== true ||
      (payload.azp && payload.azp !== clientId)
    )
      throw Error('Invalid identity')
    const address = email.parse(payload.email)
    const name =
      typeof payload.name === 'string' ? payload.name.trim().slice(0, 80) : ''
    return {
      sub: payload.sub,
      email: address,
      name: name || address.split('@')[0]!,
    }
  } catch {
    throw new HttpError(401, 'Invalid or expired Google credential')
  }
}
