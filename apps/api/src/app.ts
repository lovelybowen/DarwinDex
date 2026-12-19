import { deletionRoutes } from './modules/auth/index.js'
import { feedbackRoutes } from './modules/feedback/index.js'
import { authorizedTick, recoveryTick, type Recovery } from './recovery.js'
import { adminLogin } from './admin.js'
import { loginError } from '@darwindex/contracts/api/login'
import { playerLogin } from './login.js'
import { cardRoutes } from './modules/cards/index.js'
import { dexRoutes } from './modules/dex/index.js'
import { growthRoutes } from './modules/growth/index.js'
import { collectionRoutes } from './modules/collection/index.js'
import { profileRoutes } from './modules/profile/index.js'
import { scanRoutes, type StartScan } from './modules/scans/index.js'
import { scanError } from '@darwindex/contracts/api/scans'
import { database } from './infrastructure/database.js'
import { playerAccess, type PlayerEnv } from './middleware/player.js'
import { guestRoutes } from './modules/guest/index.js'
import { apiRouter } from './middleware/router.js'
import { z } from 'zod'
import { cors } from 'hono/cors'

const settings = z.object({
  H5_ORIGIN: z.url(),
  ADMIN_ORIGIN: z.url().optional(),
})

export function createApp(
  startTask?: (id: string) => Promise<void>,
  now = Date.now,
  startScan?: StartScan,
  recovery?: Recovery,
) {
  const env = settings.parse(process.env)
  const app = apiRouter()
  app.post('/internal/scan-recovery', async (c) => {
    if (!authorizedTick(c.req.header('Authorization'))) return c.notFound()
    const result = await recoveryTick(recovery)
    return c.json(result, result.errors ? 503 : 200)
  })
  if (env.ADMIN_ORIGIN) app.route('/', adminLogin(env.ADMIN_ORIGIN, now))
  app.use(
    '*',
    cors({ origin: env.H5_ORIGIN, credentials: true, allowMethods: ['GET', 'POST', 'PATCH', 'DELETE'] }),
  )
  app.use('/v1/player/*', async (c, next) => {
    c.header('Cache-Control', 'private, no-store')
    if (c.req.header('Origin') && c.req.header('Origin') !== env.H5_ORIGIN)
      return c.json(loginError('forbidden'), 403)
    await next()
  })
  app.route('/', playerLogin(env.H5_ORIGIN, now))
  app.route('/', deletionRoutes())
  app.route('/', profileRoutes())
  app.route('/', feedbackRoutes())
  app.route('/', collectionRoutes())
  app.route('/', growthRoutes(now))
  app.route('/', dexRoutes())
  app.route('/', cardRoutes(now))
  app.route('/', scanRoutes(now, startScan))
  const playerFallback = apiRouter<PlayerEnv>((code) => scanError(code))
  playerFallback.use('/v1/player/*', playerAccess(database()).renew)
  app.route('/', playerFallback)
  app.route('/', guestRoutes(startTask))
  return app
}
