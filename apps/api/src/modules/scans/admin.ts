import { randomUUID } from 'node:crypto'
import { getCookie } from 'hono/cookie'
import {
  AdminScans,
  AdminScan,
  listScans,
  readScan,
  readScanOriginal,
  readScanIllustration,
} from '@darwindex/contracts/api/admin'
import type { DatabaseClient } from '../../infrastructure/database.js'
import { privatePhotos } from '../../infrastructure/photos.js'
import type { apiRouter } from '../../middleware/router.js'

export function registerAdminScans(
  app: ReturnType<typeof apiRouter>,
  db: DatabaseClient,
  digest: (token: string) => string,
) {
  app.openapi(listScans, async (c) => {
    const { q, day, outcome, species, after } = c.req.valid('query')
    const [before_time = 'infinity', before_id = '00000000-0000-0000-0000-000000000000'] =
      after?.split('|') ?? []
    const { data } = await db
      .rpc('admin_scans', {
        session_hash: digest(getCookie(c, 'admin') ?? ''),
        search_text: q ?? '',
        day_filter: day ?? '',
        outcome_filter: outcome ?? '',
        species_filter: species ?? '',
        before_time,
        before_id,
      })
      .throwOnError()
    if (!data) return c.json({ code: 'unauthorized' } as const, 401)
    return c.json(AdminScans.parse(data), 200)
  })
  app.openapi(readScan, async (c) => {
    const { data } = await db
      .rpc('admin_scan', {
        session_hash: digest(getCookie(c, 'admin') ?? ''),
        target: c.req.valid('param').id,
      })
      .throwOnError()
    if (!data) return c.json({ code: 'unauthorized' } as const, 401)
    if (data === 'not_found') return c.json({ code: 'not_found' } as const, 404)
    return c.json(AdminScan.parse(data), 200)
  })
  for (const route of [readScanOriginal, readScanIllustration]) {
    app.openapi(route, async (c) => {
      const original = route === readScanOriginal
      const args = {
        session_hash: digest(getCookie(c, 'admin') ?? ''),
        target: c.req.valid('param').id,
        original,
        request_id: randomUUID(),
      }
      const asset = async (phase: string) =>
        (await db.rpc('admin_scan_asset', { ...args, phase }).throwOnError()).data
      const key = await asset('start')
      if (key === 'denied') return c.json({ code: 'unauthorized' } as const, 401)
      if (!key) return c.json({ code: 'not_found' } as const, 404)
      const bytes = await privatePhotos().find(key)
      const confirmed = await asset(bytes ? 'loaded' : 'missing')
      if (confirmed === 'denied') return c.json({ code: 'unauthorized' } as const, 401)
      if (!bytes || confirmed !== key) return c.json({ code: 'not_found' } as const, 404)
      return c.body(bytes, 200, { 'Content-Type': original ? 'image/jpeg' : 'image/png' })
    })
  }
}
