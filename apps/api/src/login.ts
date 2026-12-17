import { playerScans } from './scans.js'
import { OpenAPIHono, z } from '@hono/zod-openapi'
import { HTTPException } from 'hono/http-exception'
import { createTransport } from 'nodemailer'
import { setCookie, getCookie } from 'hono/cookie'
import { createHmac, randomBytes, randomInt } from 'node:crypto'
import {
  requestCode,
  loginError,
  verifyCode,
  Session,
  getSession,
  endSession,
} from '../../../packages/contracts/login.js'
import { database } from './database.js'

function gameZone(zone?: string) {
  if (!zone || zone.startsWith('+') || zone.startsWith('-')) return 'UTC'
  try {
    return new Intl.DateTimeFormat('en', { timeZone: zone }).resolvedOptions().timeZone
  } catch {
    return 'UTC'
  }
}

export function playerLogin(
  origin: string,
  now: () => number,
  startScan?: (id: string) => Promise<void>,
) {
  const app = new OpenAPIHono({
    defaultHook: (result, c) => {
      if (!result.success) return c.json(loginError('invalid_request'), 400)
    },
  })
  app.onError((error, c) => {
    if (error instanceof HTTPException && (error.status === 400 || error.status === 415))
      return c.json(loginError('invalid_request'), 400)
    return c.json(loginError('unavailable'), 503)
  })
  const db = database()
  function digest(value: string) {
    return createHmac('sha256', process.env.SUPABASE_SERVICE_ROLE_KEY!)
      .update('player-login:' + value)
      .digest('hex')
  }
  // Domain-separated from the stored hash. The tag alone cannot authenticate a request.
  const sessionTag = (token: string) => digest('session-tag:' + token)
  const timestamp = () => new Date(now()).toISOString()
  app.use('/v1/player/*', async (c, next) => {
    c.header('Cache-Control', 'private, no-store')
    if (c.req.header('Origin') && c.req.header('Origin') !== origin)
      return c.json(loginError('forbidden'), 403)
    await next()
  })
  app.openapi(requestCode, async (c) => {
    const { email, language } = c.req.valid('json')
    const transport = createTransport(z.url().parse(process.env.PLAYER_SMTP_URL))
    const from = z.email().parse(process.env.PLAYER_MAIL_FROM)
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
    const { data, error } = await db.auth.admin.generateLink({ type: 'magiclink', email })
    if (error) throw error
    const code = z
      .string()
      .regex(/^\d{6}$/)
      .parse(data.properties.email_otp)
    await db
      .from('player_codes')
      .update({ proof: digest(email + ':' + code) })
      .eq('mailbox', mailbox)
      .eq('challenge_id', reserved)
      .select('mailbox')
      .single()
      .throwOnError()
    const en = language === 'en'
    await transport.sendMail({
      from,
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
    // Verification mutates the Auth client. Never reuse it for service-role queries.
    const auth = database().auth
    const { data, error } = await auth.verifyOtp({ email, token: code, type: 'email' })
    if (error?.code === 'otp_expired') return c.json({ ...loginError('expired_code'), challengeId }, 422)
    if (error || !data.user || !data.session) throw new Error('Email verification unavailable')
    await auth.signOut({ scope: 'local' })
    const token = randomBytes(32).toString('hex')
    const { data: account } = await db
      .rpc('login_player', {
        verified_id: data.user.id,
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
      const { data } = await db
        .rpc('read_player_session', { session_hash: digest(token) })
        .throwOnError()
      if (data) return c.json({ ...Session.parse(data), sessionTag: sessionTag(token) }, 200)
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
  app.route('/', playerScans(digest, now, startScan))
  return app
}
