import { registerAdminScans } from './modules/scans/index.js'
import { registerPlayers } from './modules/players/index.js'
import { registerFeedback } from './modules/feedback/index.js'
import { z } from 'zod'
import { apiRouter } from './middleware/router.js'
import { deleteCookie, getCookie, setCookie } from 'hono/cookie'
import { cors } from 'hono/cors'
import { createHmac, randomBytes } from 'node:crypto'
import { loginMailer } from './infrastructure/mail.js'
import {
  catalogIdentity,
  readActivity,
  ActivityPage,
  readDashboard,
  readGrowthDashboard,
  GrowthDashboard,
  Dashboard,
  readBudgets,
  changeBudget,
  readSettings,
  changeSettings,
  AdminSession,
  requestAdminCode,
  verifyAdminCode,
  readAdmin,
  touchAdmin,
  endAdmin,
} from '@darwindex/contracts/api/admin'
import { adminBudgets, adminSettings } from './modules/billing/index.js'
import { identify, registerEditing } from './modules/catalog/index.js'
import { database } from './infrastructure/database.js'
import { loginCode, verifyLoginIdentity } from './modules/auth/index.js'

const path = '/v1/admin'

export function adminLogin(origin: string, now: () => number) {
  const db = database()
  const digest = (value: string) =>
    createHmac('sha256', process.env.SUPABASE_SERVICE_ROLE_KEY!)
      .update('admin-login:' + value)
      .digest('hex')
  const timestamp = () => new Date(now()).toISOString()
  const app = apiRouter()
  app.use('/v1/admin/*', async (c, next) => {
    c.header('Cache-Control', 'private, no-store')
    if (c.req.header('Origin') !== origin) return c.json({ code: 'forbidden' } as const, 403)
    await next()
  })
  app.use(
    '/v1/admin/*',
    cors({ origin, credentials: true, allowMethods: ['GET', 'POST', 'PATCH', 'DELETE'] }),
  )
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
    const code = loginCode('admin')
    await db
      .from('admin_codes')
      .update({ proof: digest(challengeId + ':' + code) })
      .eq('challenge_id', challengeId)
      .select('grant_id')
      .single()
      .throwOnError()
    const en = language === 'en'
    const send = loginMailer('ADMIN')
    await send({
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
    const identity = await verifyLoginIdentity(db, email, challengeId)
    const token = randomBytes(32).toString('hex')
    const { data: session } = await db
      .rpc('login_admin', {
        verified_id: identity,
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
  async function check(token: string | undefined, policy: 'verify' | 'renew') {
    if (!token) return null
    const { data } = await db
      .rpc('read_admin_session', { session_hash: digest(token), touch: policy === 'renew' })
      .throwOnError()
    return data ? AdminSession.parse(data) : null
  }
  registerPlayers(app, db, digest)
  registerAdminScans(app, db, digest)
  registerFeedback(app, db, digest)
  registerEditing(app, db, digest)
  app.openapi(readActivity, async (c) => {
    const { data } = await db
      .rpc('admin_activity', {
        session_hash: digest(getCookie(c, 'admin') ?? ''),
        filters: c.req.valid('query'),
      })
      .throwOnError()
    if (!data) return c.json({ code: 'unauthorized' } as const, 401)
    return c.json(ActivityPage.parse(data), 200)
  })
  app.openapi(readDashboard, async (c) => {
    const { data } = await db
      .rpc('admin_dashboard', {
        session_hash: digest(getCookie(c, 'admin') ?? ''),
        days: Number(c.req.valid('query').days),
      })
      .throwOnError()
    if (!data) return c.json({ code: 'unauthorized' } as const, 401)
    return c.json(Dashboard.parse(data), 200)
  })
  app.openapi(readGrowthDashboard, async (c) => {
    const { data } = await db
      .rpc('admin_dashboard_growth', {
        session_hash: digest(getCookie(c, 'admin') ?? ''),
        days: Number(c.req.valid('query').days),
      })
      .throwOnError()
    if (!data) return c.json({ code: 'unauthorized' } as const, 401)
    return c.json(GrowthDashboard.parse(data), 200)
  })
  app.openapi(readSettings, async (c) => {
    const token = getCookie(c, 'admin')
    const result =
      token && (await adminSettings(db, digest(token), undefined, c.req.valid('query').requestId))
    if (!result || result === 'conflict') return c.json({ code: 'unauthorized' } as const, 401)
    return c.json(result, 200)
  })
  app.openapi(changeSettings, async (c) => {
    const token = getCookie(c, 'admin')
    const result = token && (await adminSettings(db, digest(token), c.req.valid('json')))
    if (!result) return c.json({ code: 'unauthorized' } as const, 401)
    if (result === 'conflict') return c.json({ code: 'conflict' } as const, 409)
    return c.json(result, 200)
  })
  app.openapi(readBudgets, async (c) => {
    const token = getCookie(c, 'admin')
    const result =
      token && (await adminBudgets(db, digest(token), undefined, c.req.valid('query').requestId))
    if (!result || result === 'conflict') return c.json({ code: 'unauthorized' } as const, 401)
    return c.json(result, 200)
  })
  app.openapi(changeBudget, async (c) => {
    const token = getCookie(c, 'admin')
    const result = token && (await adminBudgets(db, digest(token), c.req.valid('json')))
    if (!result) return c.json({ code: 'unauthorized' } as const, 401)
    if (result === 'conflict') return c.json({ code: 'conflict' } as const, 409)
    return c.json(result, 200)
  })
  app.openapi(catalogIdentity, async (c) => {
    const token = getCookie(c, 'admin')
    const result = token && (await identify(db, digest(token), c.req.valid('json')))
    if (!result) return c.json({ code: 'unauthorized' } as const, 401)
    return c.json(result, 200)
  })
  app.openapi(readAdmin, async (c) => {
    const session = await check(getCookie(c, 'admin'), 'verify')
    if (!session) return c.json({ code: 'unauthorized' } as const, 401)
    return c.json(session, 200)
  })
  app.openapi(touchAdmin, async (c) => {
    const session = await check(getCookie(c, 'admin'), 'renew')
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
