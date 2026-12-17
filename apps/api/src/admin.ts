import { OpenAPIHono, z } from '@hono/zod-openapi'
import { deleteCookie, getCookie, setCookie } from 'hono/cookie'
import { cors } from 'hono/cors'
import { HTTPException } from 'hono/http-exception'
import { createHmac, randomBytes } from 'node:crypto'
import { createTransport } from 'nodemailer'
import {
  AdminSession,
  requestAdminCode,
  verifyAdminCode,
  readAdmin,
  touchAdmin,
  endAdmin,
} from '../../../packages/contracts/admin.js'
import { database } from './database.js'

const path = '/v1/admin'

export function adminLogin(origin: string, now: () => number) {
  const db = database()
  const digest = (value: string) =>
    createHmac('sha256', process.env.SUPABASE_SERVICE_ROLE_KEY!)
      .update('admin-login:' + value)
      .digest('hex')
  const timestamp = () => new Date(now()).toISOString()
  const app = new OpenAPIHono({
    defaultHook: (result, c) => {
      if (!result.success) return c.json({ code: 'invalid_request' } as const, 400)
    },
  })
  app.onError((error, c) => {
    if (error instanceof HTTPException && (error.status === 400 || error.status === 415))
      return c.json({ code: 'invalid_request' } as const, 400)
    return c.json({ code: 'unavailable' } as const, 503)
  })
  app.use('/v1/admin/*', async (c, next) => {
    c.header('Cache-Control', 'private, no-store')
    if (c.req.header('Origin') !== origin) return c.json({ code: 'forbidden' } as const, 403)
    await next()
  })
  app.use('/v1/admin/*', cors({ origin, credentials: true, allowMethods: ['GET', 'POST', 'DELETE'] }))
  app.openapi(requestAdminCode, async (c) => {
    const { email, language } = c.req.valid('json')
    const source = process.env.VERCEL ? c.req.header('x-vercel-forwarded-for') : undefined
    const issued = timestamp()
    const { data: reserved } = await db
      .rpc('reserve_admin_code', {
        mailbox: email,
        origin_key: digest('source:' + (source ?? 'local')),
        at_time: issued,
      })
      .throwOnError()
    if (reserved === 'forbidden') return c.json({ code: 'forbidden' } as const, 403)
    if (reserved === 'rate_limited') return c.json({ code: 'rate_limited' } as const, 429)
    const challengeId = z.uuid().parse(reserved)
    const { data, error } = await db.auth.admin.generateLink({ type: 'magiclink', email })
    if (error) throw error
    const code = z
      .string()
      .regex(/^\d{6}$/)
      .parse(data.properties.email_otp)
    await db
      .from('admin_codes')
      .update({ proof: digest(challengeId + ':' + code) })
      .eq('challenge_id', challengeId)
      .select('grant_id')
      .single()
      .throwOnError()
    const en = language === 'en'
    const transport = createTransport(z.url().parse(process.env.ADMIN_SMTP_URL))
    await transport.sendMail({
      from: z.email().parse(process.env.ADMIN_MAIL_FROM),
      to: email,
      subject: en ? 'DarwinDex admin sign-in code' : 'DarwinDex 管理员登录验证码',
      text: en
        ? `Your administrator sign-in code is ${code}. It expires in 10 minutes. Do not share this code.`
        : `你的管理员登录验证码是 ${code}，10 分钟内有效。请勿告诉他人。`,
    })
    const elapsed = Math.max(0, Math.floor((now() - Date.parse(issued)) / 1000))
    return c.json(
      { challengeId, resendAfter: Math.max(0, 60 - elapsed), expiresIn: Math.max(0, 600 - elapsed) },
      200,
    )
  })
  app.openapi(verifyAdminCode, async (c) => {
    const { email, code, challengeId } = c.req.valid('json')
    const { data: grant } = await db
      .rpc('redeem_admin_code', {
        mailbox: email,
        requested_id: challengeId,
        answer: digest(challengeId + ':' + code),
        at_time: timestamp(),
      })
      .throwOnError()
    if (grant === 'wrong_code' || grant === 'expired_code') return c.json({ code: grant } as const, 422)
    const auth = database().auth
    const { data, error } = await auth.verifyOtp({ email, token: code, type: 'email' })
    if (error?.code === 'otp_expired') return c.json({ code: 'expired_code' } as const, 422)
    if (error || !data.user || !data.session) throw new Error('Email verification unavailable')
    await auth.signOut({ scope: 'local' })
    const token = randomBytes(32).toString('hex')
    const { data: session } = await db
      .rpc('login_admin', {
        verified_id: data.user.id,
        authorized_id: grant,
        mailbox: email,
        session_hash: digest(token),
      })
      .throwOnError()
    if (!session) return c.json({ code: 'forbidden' } as const, 403)
    const profile = AdminSession.parse(session)
    setCookie(c, 'admin', token, {
      path,
      httpOnly: true,
      secure: origin.startsWith('https:'),
      sameSite: 'Strict',
      maxAge: 43200,
    })
    return c.json(profile, 200)
  })
  async function check(token: string | undefined, touch: boolean) {
    if (!token) return null
    const { data } = await db
      .rpc('read_admin_session', { session_hash: digest(token), touch })
      .throwOnError()
    return data ? AdminSession.parse(data) : null
  }
  app.openapi(readAdmin, async (c) => {
    const session = await check(getCookie(c, 'admin'), false)
    if (!session) return c.json({ code: 'unauthorized' } as const, 401)
    return c.json(session, 200)
  })
  app.openapi(touchAdmin, async (c) => {
    const session = await check(getCookie(c, 'admin'), true)
    if (!session) return c.json({ code: 'unauthorized' } as const, 401)
    return c.json(session, 200)
  })
  app.openapi(endAdmin, async (c) => {
    const token = getCookie(c, 'admin')
    if (token) await db.from('admin_sessions').delete().eq('token_hash', digest(token)).throwOnError()
    deleteCookie(c, 'admin', { path })
    return c.body(null, 204)
  })
  return app
}
