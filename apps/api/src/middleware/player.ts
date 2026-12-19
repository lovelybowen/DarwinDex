import { Session } from '@darwindex/contracts/api/login'
import { scanError } from '@darwindex/contracts/api/scans'
import type { Context, MiddlewareHandler } from 'hono'
import { getCookie } from 'hono/cookie'
import { createHmac } from 'node:crypto'
import type { DatabaseClient } from '../infrastructure/database.js'

export type PlayerEnv = {
  Variables: { owner: string; email: string; zone: string; sessionHash: string; submissionId?: string }
}
type SessionPolicy = 'verify' | 'renew'

export function playerDigest(value: string) {
  return createHmac('sha256', process.env.SUPABASE_SERVICE_ROLE_KEY!)
    .update('player-login:' + value)
    .digest('hex')
}

export async function playerSession(
  db: DatabaseClient,
  hash: string,
  policy: SessionPolicy | 'foreground',
) {
  const procedure = {
    verify: 'peek_player_session',
    renew: 'read_player_session',
    foreground: 'open_player_session',
  } as const
  const { data } = await db.rpc(procedure[policy], { session_hash: hash }).throwOnError()
  return data ? Session.parse(data) : null
}

export function playerAccess(db: DatabaseClient) {
  function requirePlayer(policy: SessionPolicy): MiddlewareHandler<PlayerEnv> {
    return async (c, next) => {
      const token = getCookie(c, 'player')
      if (!token) return c.json(scanError('unauthorized'), 401)
      const hash = playerDigest(token)
      const session = await playerSession(db, hash, policy)
      if (!session) return c.json(scanError('unauthorized'), 401)
      const { player } = session
      if (player.id !== c.req.header('x-player-id')?.toLowerCase())
        return c.json(scanError('forbidden'), 403)
      c.set('owner', player.id)
      c.set('email', player.email)
      c.set('zone', player.timeZone)
      c.set('sessionHash', hash)
      await next()
    }
  }

  const verify = requirePlayer('verify')
  const renew = requirePlayer('renew')
  const photo: MiddlewareHandler<PlayerEnv> = (c, next) =>
    c.req.query('verify') === '1' ? verify(c, next) : renew(c, next)
  return {
    verify,
    renew,
    photo,
    async authorized(c: Context<PlayerEnv>) {
      const session = await playerSession(db, c.get('sessionHash'), 'verify')
      return session?.player.id === c.get('owner')
    },
  }
}
