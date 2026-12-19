import type { Context } from 'hono'
import type { z } from 'zod'
import { getCookie } from 'hono/cookie'
import {
  AdminPlayers,
  AdminPlayer,
  AdminDex,
  listPlayers,
  readPlayer,
  readPlayerDex,
  PlayerAccessResult,
  disablePlayer,
  restorePlayer,
  GrantResult,
  type ScanGrant,
  grantScans,
  readScanGrant,
  readCardArt,
} from '@darwindex/contracts/api/admin'
import type { DatabaseClient } from '../../infrastructure/database.js'
import { privatePhotos } from '../../infrastructure/photos.js'
import type { apiRouter } from '../../middleware/router.js'

function boundary(after?: string) {
  const [before_time = 'infinity', before_id = '00000000-0000-0000-0000-000000000000'] =
    after?.split('|') ?? []
  return { before_time, before_id }
}

export function registerPlayers(
  app: ReturnType<typeof apiRouter>,
  db: DatabaseClient,
  digest: (token: string) => string,
) {
  app.openapi(listPlayers, async (c) => {
    const { q, access, days, after } = c.req.valid('query')
    const { data } = await db
      .rpc('admin_players', {
        session_hash: digest(getCookie(c, 'admin') ?? ''),
        search_text: q ?? '',
        access_filter: access,
        joined_days: Number(days),
        ...boundary(after),
      })
      .throwOnError()
    if (!data) return c.json({ code: 'unauthorized' } as const, 401)
    return c.json(AdminPlayers.parse(data), 200)
  })
  app.openapi(readPlayer, async (c) => {
    const { data } = await db
      .rpc('admin_player', {
        session_hash: digest(getCookie(c, 'admin') ?? ''),
        owner_id: c.req.valid('param').id,
        ...boundary(c.req.valid('query').after),
      })
      .throwOnError()
    if (!data) return c.json({ code: 'unauthorized' } as const, 401)
    if (data === 'not_found') return c.json({ code: 'not_found' } as const, 404)
    return c.json(AdminPlayer.parse(data), 200)
  })
  async function access(
    c: Context,
    owner_id: string,
    command: { operator: string; accessVersion: string },
    disable_account: boolean,
  ) {
    const { data } = await db
      .rpc('admin_player_access', {
        session_hash: digest(getCookie(c, 'admin') ?? ''),
        owner_id,
        operator_email: command.operator,
        expected_version: command.accessVersion,
        disable_account,
      })
      .throwOnError()
    if (data === 'unauthorized') return c.json({ code: data } as const, 401)
    if (data === 'not_found') return c.json({ code: data } as const, 404)
    if (data === 'conflict') return c.json({ code: data } as const, 409)
    return c.json(PlayerAccessResult.parse(data), 200)
  }
  app.openapi(disablePlayer, (c) => access(c, c.req.valid('param').id, c.req.valid('json'), true))
  app.openapi(restorePlayer, (c) => access(c, c.req.valid('param').id, c.req.valid('json'), false))
  async function grant(
    c: Context,
    owner_id: string,
    operation: string,
    command?: z.infer<typeof ScanGrant>,
  ) {
    const { data } = await db
      .rpc('admin_scan_grant', {
        session_hash: digest(getCookie(c, 'admin') ?? ''),
        owner_id,
        operation,
        command,
      })
      .throwOnError()
    if (data === 'unauthorized') return c.json({ code: data } as const, 401)
    if (data === 'not_found') return c.json({ code: data } as const, 404)
    if (data === 'conflict') return c.json({ code: data } as const, 409)
    return c.json(GrantResult.parse(data), 200)
  }
  app.openapi(grantScans, (c) => {
    const body = c.req.valid('json')
    return grant(c, c.req.valid('param').id, body.requestId, body)
  })
  app.openapi(readScanGrant, (c) => grant(c, c.req.valid('param').id, c.req.valid('query').requestId))
  app.openapi(readPlayerDex, async (c) => {
    const { species, after } = c.req.valid('query')
    const { data } = await db
      .rpc('admin_player_dex', {
        session_hash: digest(getCookie(c, 'admin') ?? ''),
        owner_id: c.req.valid('param').id,
        species_filter: species ?? '',
        ...boundary(after),
      })
      .throwOnError()
    if (!data) return c.json({ code: 'unauthorized' } as const, 401)
    if (data === 'not_found') return c.json({ code: 'not_found' } as const, 404)
    return c.json(AdminDex.parse(data), 200)
  })
  app.openapi(readCardArt, async (c) => {
    const args = { session_hash: digest(getCookie(c, 'admin') ?? ''), target: c.req.valid('param').id }
    const scan = async () => (await db.rpc('admin_card_scan', args).throwOnError()).data
    const id = await scan()
    if (id === 'unauthorized') return c.json({ code: 'unauthorized' } as const, 401)
    if (!id) return c.json({ code: 'not_found' } as const, 404)
    const bytes = await privatePhotos().find('illustrations/players/' + id)
    if (!bytes || (await scan()) !== id) return c.json({ code: 'not_found' } as const, 404)
    return c.body(bytes, 200, { 'Content-Type': 'image/png' })
  })
}
