import { editProfile, readAvatar, readProfile, scanError } from '@darwindex/contracts/api/scans'
import { database } from '../../infrastructure/database.js'
import { playerAccess, type PlayerEnv } from '../../middleware/player.js'
import { apiRouter } from '../../middleware/router.js'
import { updateProfile } from './commands.js'
import { currentAvatar, playerProfile } from './queries.js'

export function profileRoutes() {
  const db = database()
  const app = apiRouter<PlayerEnv>((code) => scanError(code))
  const { verify, renew, authorized } = playerAccess(db)

  app.openapi({ ...readProfile, middleware: verify }, async (c) => {
    const profile = await playerProfile(db, c.get('owner'), c.req.valid('query'))
    if (!profile) return c.json(scanError('unauthorized'), 401)
    return c.json(profile, 200)
  })
  app.openapi({ ...editProfile, middleware: renew }, async (c) => {
    const result = await updateProfile(db, c.get('owner'), c.get('sessionHash'), c.req.valid('json'))
    if ('code' in result)
      return c.json(scanError(result.code), result.code === 'unauthorized' ? 401 : 404)
    return c.json(result, 200)
  })
  app.openapi({ ...readAvatar, middleware: verify }, async (c) => {
    const bytes = await currentAvatar(db, c.get('owner'), c.req.valid('param').version)
    if (!bytes) return c.json(scanError('not_found'), 404)
    if (!(await authorized(c))) return c.json(scanError('unauthorized'), 401)
    return c.body(bytes, 200, { 'Content-Type': 'image/png' })
  })
  return app
}
