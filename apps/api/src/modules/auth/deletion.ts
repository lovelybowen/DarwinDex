import { randomBytes } from 'node:crypto'
import {
  requestDeletion,
  verifyDeletion,
  decideDeletion,
  loginError,
} from '@darwindex/contracts/api/login'
import { database } from '../../infrastructure/database.js'
import { loginMailer } from '../../infrastructure/mail.js'
import { playerAccess, playerDigest, type PlayerEnv } from '../../middleware/player.js'
import { apiRouter } from '../../middleware/router.js'
import { loginCode } from './codes.js'

export function deletionRoutes() {
  const db = database()
  const app = apiRouter<PlayerEnv>(loginError)
  const { verify: middleware } = playerAccess(db)
  const proof = (email: string, code: string) => playerDigest('deletion:' + email + ':' + code)
  const ticket = (token: string) => playerDigest('confirmation:' + token)
  app.openapi({ ...requestDeletion, middleware }, async (c) => {
    const email = c.get('email')
    const code = loginCode('deletion')
    const source = process.env.VERCEL ? c.req.header('x-vercel-forwarded-for') : undefined
    const send = loginMailer('PLAYER')
    const { data: challengeId } = await db
      .rpc('request_deletion_code', {
        owner_id: c.get('owner'),
        session_hash: c.get('sessionHash'),
        origin_key: playerDigest('source:' + (source ?? 'local')),
        answer: proof(email, code),
      })
      .throwOnError()
    if (!challengeId) return c.json(loginError('rate_limited'), 429)
    const en = c.req.valid('json').language === 'en'
    await send({
      to: email,
      subject: en ? 'DarwinDex account deletion code' : 'DarwinDex 注销玩家账号验证码',
      text: en
        ? `Your player account deletion code is ${code}. It expires in 10 minutes. Verification alone won’t delete your account. Do not share this code.`
        : `你的玩家账号注销验证码是 ${code}，10 分钟内有效。验证后仍需确认才会注销。请勿告诉他人。`,
    })
    return c.json({ challengeId, resendAfter: 60 }, 200)
  })
  app.openapi({ ...verifyDeletion, middleware }, async (c) => {
    const { code, challengeId } = c.req.valid('json')
    const confirmation = randomBytes(32).toString('hex')
    const { data } = await db
      .rpc('verify_deletion_code', {
        owner_id: c.get('owner'),
        session_hash: c.get('sessionHash'),
        challenge: challengeId,
        answer: proof(c.get('email'), code),
        ticket: ticket(confirmation),
      })
      .throwOnError()
    if (data !== 'accepted')
      return c.json(loginError(data === 'wrong_code' ? 'wrong_code' : 'expired_code'), 422)
    return c.json(
      {
        confirmation,
        revoke: 'all_player_sessions' as const,
        remove: 'account_and_private_assets' as const,
        cleanupHours: 24 as const,
        backupDays: 7 as const,
      },
      200,
    )
  })
  app.openapi({ ...decideDeletion, middleware }, async (c) => {
    const { confirmation, decision } = c.req.valid('json')
    const { data } = await db
      .rpc('decide_player_deletion', {
        owner_id: c.get('owner'),
        session_hash: c.get('sessionHash'),
        ticket: ticket(confirmation),
        remove_account: decision === 'delete',
      })
      .throwOnError()
    if (data === 'unauthorized') return c.json(loginError('unauthorized'), 401)
    if (data === 'expired_code') return c.json(loginError('expired_code'), 422)
    return c.body(null, 204)
  })
  return app
}
