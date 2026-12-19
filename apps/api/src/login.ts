import { playerDigest as digest, playerSession } from './middleware/player.js'
import { apiRouter } from './middleware/router.js'
import { z } from 'zod'
import { loginMailer } from './infrastructure/mail.js'
import { setCookie, getCookie } from 'hono/cookie'
import { randomBytes, randomInt } from 'node:crypto'
import {
  requestCode,
  loginError,
  verifyCode,
  Session,
  getSession,
  endSession,
} from '@darwindex/contracts/api/login'
import { database } from './infrastructure/database.js'
import { loginCode, verifyLoginIdentity } from './modules/auth/index.js'

function gameZone(zone?: string) {
  if (!zone || zone.startsWith('+') || zone.startsWith('-')) return 'UTC'
  try {
    return new Intl.DateTimeFormat('en', { timeZone: zone }).resolvedOptions().timeZone
  } catch {
    return 'UTC'
  }
}

export function playerLogin(origin: string, now: () => number) {
  const app = apiRouter(loginError)
  const db = database()
  // Domain-separated from the stored hash. The tag alone cannot authenticate a request.
  const sessionTag = (token: string) => digest('session-tag:' + token)
  const timestamp = () => new Date(now()).toISOString()
  app.openapi(requestCode, async (c) => {
    const { email, language } = c.req.valid('json')
    const send = loginMailer('PLAYER')
    const source = process.env.VERCEL ? c.req.header('x-vercel-forwarded-for') : undefined
    const issued = timestamp()
    const mailbox = digest(email)
    const { data: reserved } = await db
      .rpc('reserve_player_code', {
        address_key: mailbox,
        origin_key: digest('source:' + (source ?? 'local')),
        at_time: issued,
      })
      .throwOnError()
    if (!reserved) return c.json(loginError('rate_limited'), 429)
    const code = loginCode('player')
    await db
      .from('player_codes')
      .update({ proof: digest(email + ':' + code) })
      .eq('mailbox', mailbox)
      .eq('challenge_id', reserved)
      .select('mailbox')
      .single()
      .throwOnError()
    const en = language === 'en'
    await send({
      to: email,
      subject: en ? 'DarwinDex sign-in code' : 'DarwinDex 玩家登录验证码',
      text: en
        ? `Your player sign-in code is ${code}. It expires in 10 minutes. Do not share this code.`
        : `你的玩家登录验证码是 ${code}，10 分钟内有效。请勿告诉他人。`,
    })
    const elapsed = Math.max(0, Math.floor((now() - Date.parse(issued)) / 1000))
    return c.json(
      {
        challengeId: reserved,
        resendAfter: Math.max(0, 60 - elapsed),
        expiresIn: Math.max(0, 600 - elapsed),
      },
      200,
    )
  })
  app.openapi(verifyCode, async (c) => {
    const { email, challengeId, code, timeZone } = c.req.valid('json')
    const { data: result } = await db
      .rpc('redeem_player_code', {
        address_key: digest(email),
        requested_id: challengeId,
        answer: digest(email + ':' + code),
        at_time: timestamp(),
      })
      .throwOnError()
    if (result === 'wrong_code') return c.json({ ...loginError('wrong_code'), challengeId }, 422)
    if (result !== 'accepted') return c.json({ ...loginError('expired_code'), challengeId }, 422)
    const identity = await verifyLoginIdentity(db, email, challengeId)
    const token = randomBytes(32).toString('hex')
    const { data: account } = await db
      .rpc('login_player', {
        verified_id: identity,
        mailbox: email,
        initial_name: 'Scout' + randomInt(100000, 1000000),
        zone: gameZone(timeZone),
        session_hash: digest(token),
      })
      .throwOnError()
    const denied = z
      .object({ code: z.enum(['not_admitted', 'disabled', 'registration_closed']) })
      .safeParse(account)
    if (denied.success) return c.json({ ...loginError(denied.data.code), challengeId }, 403)
    const profile = Session.parse(account)
    setCookie(c, 'player', token, {
      path: '/v1/player',
      httpOnly: true,
      secure: origin.startsWith('https:'),
      sameSite: 'Strict',
      maxAge: 180 * 86400,
    })
    return c.json({ ...profile, sessionTag: sessionTag(token) }, 200)
  })
  app.openapi(getSession, async (c) => {
    const token = getCookie(c, 'player')
    if (token) {
      const session = await playerSession(
        db,
        digest(token),
        c.req.valid('header')['x-player-entry'] ? 'foreground' : 'renew',
      )
      if (session) return c.json({ ...session, sessionTag: sessionTag(token) }, 200)
    }
    return c.json(loginError('unauthorized'), 401)
  })
  app.openapi(endSession, async (c) => {
    const token = getCookie(c, 'player')
    const expected = c.req.valid('header')['x-player-session']
    if (token && expected !== undefined && expected !== sessionTag(token))
      return c.json(loginError('forbidden'), 403)
    if (token) await db.from('player_sessions').delete().eq('token_hash', digest(token)).throwOnError()
    // Revoke on the server only. A late Set-Cookie here would erase a newer login.
    return c.body(null, 204)
  })
  return app
}
