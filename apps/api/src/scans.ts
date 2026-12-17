import { stageAvatar, currentAvatar, clearAvatars } from './avatars.js'
import { cleanDiscards } from './discard-cleanup.js'
import type { Context } from 'hono'
import { HTTPException } from 'hono/http-exception'
import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { OpenAPIHono } from '@hono/zod-openapi'
import { getCookie } from 'hono/cookie'
import { Session } from '../../../packages/contracts/login.js'
import {
  scanError,
  scanner,
  playerUpload,
  submitScan,
  submission,
  activePhoto,
  activeIllustration,
  pendingCard,
  PendingCard,
  DrawingStage,
  scanProgress,
  scanOutcome,
  ScanOutcome,
  DexPage,
  dexPage,
  dexCard,
  DexCard,
  markRead,
  ReadMarker,
  collectedOriginal,
  growthSummary,
  PlayerProfile,
  readProfile,
  editProfile,
  readAvatar,
  GrowthSummary,
  CardDecision,
  cardDecision,
  saveCard,
  discardCard,
  collectedIllustration,
  ScanStage,
  Identification,
  ScanReceipt,
  ScannerState,
} from '../../../packages/contracts/scans.js'
import { database } from './database.js'
import { publishedRange } from './species-range.js'
import { privatePhotos } from './photos.js'

export function playerScans(
  digest: (value: string) => string,
  now: () => number,
  startScan?: (id: string) => Promise<void>,
) {
  const db = database()
  const photos = privatePhotos()
  type PlayerEnv = {
    Variables: { owner: string; zone: string; sessionHash: string; submissionId?: string }
  }
  const app = new OpenAPIHono<PlayerEnv>({
    defaultHook: (result, c) => {
      if (!result.success) return c.json(scanError('invalid_request'), 400)
    },
  })
  app.onError((error, c) => {
    if (error instanceof HTTPException && (error.status === 400 || error.status === 415))
      return c.json(scanError('invalid_request'), 400)
    return c.json(scanError('unavailable', c.get('submissionId')), 503)
  })
  app.use('/v1/player/*', async (c, next) => {
    const token = getCookie(c, 'player')
    if (!token) return c.json(scanError('unauthorized'), 401)
    const sessionHash = digest(token)
    const sessionRead =
      c.req.path === growthSummary.path ||
      (c.req.method === 'GET' &&
        (c.req.path === readProfile.path || c.req.path.startsWith(readProfile.path + '/avatar/'))) ||
      c.req.path === dexPage.path ||
      c.req.path.endsWith('/illustration') ||
      (c.req.query('verify') === '1' &&
        (c.req.path.endsWith('/photo') || c.req.path.endsWith('/original')))
        ? 'peek_player_session'
        : 'read_player_session'
    const { data } = await db.rpc(sessionRead, { session_hash: sessionHash }).throwOnError()
    if (!data) return c.json(scanError('unauthorized'), 401)
    const { player } = Session.parse(data)
    if (player.id !== c.req.header('x-player-id')?.toLowerCase())
      return c.json(scanError('forbidden'), 403)
    c.set('owner', player.id)
    c.set('zone', player.timeZone)
    c.set('sessionHash', sessionHash)
    await next()
  })
  function scans(owner: string) {
    return db
      .from('player_scans')
      .select(
        'id,submissionId:submission_id,receivedAt:received_at,remaining,instance_id,upload_sha256,upload_bytes',
      )
      .eq('player_id', owner)
  }
  async function dispatch(id: string, replay = false) {
    // The receipt is durable even if workflow dispatch is unavailable.
    try {
      if (!startScan) return
      if (replay) {
        const { data } = await db
          .from('scan_tasks')
          .select('player_scans!inner(id)')
          .eq('observation_id', id)
          .eq('stage', 'queued')
          .is('workflow_id', null)
          .is('player_scans.released_at', null)
          .maybeSingle()
          .throwOnError()
        if (!data) return
      }
      await startScan(id)
    } catch {
      console.warn('Scan dispatch pending')
    }
  }
  const receipt = (row: object) => ScanReceipt.parse({ ...row, status: 'queued', charged: 1 })
  async function catchUp(owner: string) {
    const { data } = await db.rpc('collect_due', { owner_id: owner }).throwOnError()
    return z.object({ nextDeadline: z.string().nullable() }).parse(data).nextDeadline
  }
  app.openapi(readProfile, async (c) => {
    const owner = c.get('owner')
    const { section, after } = c.req.valid('query')
    if (section) await catchUp(owner)
    const { data } = await db
      .rpc('player_profile', { owner_id: owner, section, after_card: after })
      .throwOnError()
    if (!data) return c.json(scanError('unauthorized'), 401)
    return c.json(PlayerProfile.parse(data), 200)
  })
  app.openapi(editProfile, async (c) => {
    const owner = c.get('owner')
    const change = c.req.valid('json')
    const updates: { display_name?: string; official_name?: string; image_id?: string } = {}
    if ('nickname' in change) updates.display_name = change.nickname
    else if ('official' in change.avatar) updates.official_name = change.avatar.official
    else {
      const copy = await stageAvatar(owner, change.avatar.cardId)
      if (!copy) return c.json(scanError('not_found'), 404)
      updates.image_id = copy
    }
    const { data } = await db
      .rpc('set_player_profile', { owner_id: owner, session_hash: c.get('sessionHash'), ...updates })
      .throwOnError()
    const result = z
      .union([PlayerProfile, z.object({ code: z.enum(['unauthorized', 'not_found']) })])
      .parse(data)
    if ('code' in result)
      return c.json(scanError(result.code), result.code === 'unauthorized' ? 401 : 404)
    if ('avatar' in change) await clearAvatars(owner).catch(() => console.warn('Avatar cleanup pending'))
    return c.json(result, 200)
  })
  app.openapi(readAvatar, async (c) => {
    const bytes = await currentAvatar(c.get('owner'), c.req.valid('param').version)
    if (!bytes) return c.json(scanError('not_found'), 404)
    if (!(await authorized(c))) return c.json(scanError('unauthorized'), 401)
    return c.body(bytes, 200, { 'Content-Type': 'image/png' })
  })
  app.openapi(growthSummary, async (c) => {
    const owner = c.get('owner')
    await catchUp(owner)
    const { data } = await db
      .rpc('growth_summary', { owner_id: owner, decision: new Date(now()).toISOString() })
      .throwOnError()
    if (!data) return c.json(scanError('unauthorized'), 401)
    return c.json(GrowthSummary.parse(data), 200)
  })
  app.openapi(dexPage, async (c) => {
    const owner = c.get('owner')
    await catchUp(owner)
    const { data } = await db
      .rpc('browse_dex', { owner_id: owner, filters: c.req.valid('query') })
      .throwOnError()
    return c.json(DexPage.parse(data), 200)
  })
  app.openapi(scanner, async (c) => {
    const owner = c.get('owner')
    const nextDeadline = await catchUp(owner)
    const serverTime = new Date(now()).toISOString()
    const { data } = await db
      .rpc('scanner_state', {
        owner_id: owner,
        browser_id: c.req.valid('query').instanceId,
        zone: c.get('zone'),
        decision: serverTime,
      })
      .throwOnError()
    return c.json(
      ScannerState.parse({
        ...(typeof data === 'object' ? data : {}),
        serverTime,
        nextDeadline,
      }),
      200,
    )
  })
  app.openapi(playerUpload, async (c) => {
    c.set('submissionId', c.req.valid('json').submissionId)
    const { data: existing } = await scans(c.get('owner'))
      .eq('submission_id', c.req.valid('json').submissionId)
      .maybeSingle()
      .throwOnError()
    if (existing) return c.json(scanError('conflict', existing.submissionId), 409)
    const putUrl = await photos.sign('players/' + c.get('owner'), c.req.valid('json'))
    return c.json({ putUrl }, 200)
  })
  app.openapi(submission, async (c) => {
    c.set('submissionId', c.req.valid('param').id)
    const { data } = await scans(c.get('owner'))
      .eq('submission_id', c.req.valid('param').id)
      .maybeSingle()
      .throwOnError()
    if (!data) return c.json(scanError('not_found', c.get('submissionId')), 404)
    return c.json(receipt(data), 200)
  })
  app.openapi(submitScan, async (c) => {
    const owner = c.get('owner')
    const { discovery, ...upload } = c.req.valid('json')
    c.set('submissionId', upload.submissionId)
    const { data: prior } = await scans(owner)
      .eq('submission_id', upload.submissionId)
      .maybeSingle()
      .throwOnError()
    if (prior) {
      if (
        prior.instance_id !== upload.instanceId ||
        prior.upload_sha256 !== upload.sha256 ||
        prior.upload_bytes !== upload.bytes
      )
        return c.json(scanError('conflict', upload.submissionId), 409)
      await dispatch(prior.id, true)
      return c.json(receipt(prior), 200)
    }
    await catchUp(owner)
    // Each attempt owns a separate object. A losing race can only remove its own copy.
    const key = 'photos/players/' + owner + '/' + randomUUID()
    if (!(await photos.accept('players/' + owner, upload, key)))
      return c.json(scanError('invalid_upload', upload.submissionId), 422)
    const intake = {
      owner_id: owner,
      session_hash: c.get('sessionHash'),
      browser_id: upload.instanceId,
      submission: upload.submissionId,
      digest: upload.sha256,
      size_bytes: upload.bytes,
      asset_key: key,
    }
    const { data, error } = discovery
      ? await db.rpc('receive_located_scan', {
          ...intake,
          lat: discovery.latitude,
          lon: discovery.longitude,
        })
      : await db.rpc('receive_scan', intake)
    // Never delete on an ambiguous transport failure. The commit may have succeeded.
    if (error) {
      if (/^[0-9A-Z]{5}$/.test(error.code)) await photos.discard(key)
      throw error
    }
    const result = z
      .union([
        z.object({
          code: z.enum(['unauthorized', 'conflict', 'occupied', 'paused', 'budget', 'exhausted']),
        }),
        z.object({
          photoKey: z.string(),
          id: z.uuid(),
          submissionId: z.uuid(),
          receivedAt: z.string(),
          remaining: z.number(),
        }),
      ])
      .parse(data)
    if ('code' in result || result.photoKey !== key) await photos.discard(key)
    if ('code' in result) {
      if (result.code === 'unauthorized') return c.json(scanError('unauthorized'), 401)
      return c.json(scanError(result.code, upload.submissionId), 409)
    }
    if (result.photoKey === key) await dispatch(result.id)
    return c.json(receipt(result), 200)
  })
  function activeScan<Fields extends string>(
    owner: string,
    id: string,
    instance: string,
    fields: Fields,
  ) {
    return db
      .from('player_scans')
      .select(fields)
      .eq('id', id)
      .eq('instance_id', instance)
      .eq('player_id', owner)
      .is('released_at', null)
      .maybeSingle()
      .throwOnError()
  }
  function settledScan(owner: string, id: string, instance: string) {
    return db
      .from('player_scans')
      .select('id,scan_tasks!inner(stage,result_reason,result_species,settlement)')
      .eq('id', id)
      .eq('instance_id', instance)
      .eq('player_id', owner)
      .not('scan_tasks.settled_at', 'is', null)
      .maybeSingle()
      .throwOnError()
  }
  app.openapi(scanOutcome, async (c) => {
    const { data } = await settledScan(
      c.get('owner'),
      c.req.valid('param').id,
      c.req.valid('query').instanceId,
    )
    if (!data) return c.json(scanError('not_found'), 404)
    const { result_reason, settlement, result_species } = data.scan_tasks
    return c.json(
      ScanOutcome.parse({ id: data.id, reason: result_reason, settlement, species: result_species }),
      200,
    )
  })
  app.openapi(scanProgress, async (c) => {
    const { data } = await activeScan(
      c.get('owner'),
      c.req.valid('param').id,
      c.req.valid('query').instanceId,
      'id,scan_tasks!inner(stage,identification,drawing),player_cards(id)',
    )
    if (!data) {
      // Terminal outcomes release the camera slot and revoke the photo. A final
      // poll still needs to signal completion to the observing browser.
      const { data: ended } = await settledScan(
        c.get('owner'),
        c.req.valid('param').id,
        c.req.valid('query').instanceId,
      )
      if (!ended) return c.json(scanError('not_found'), 404)
      return c.json(
        { id: ended.id, stage: ScanStage.parse(ended.scan_tasks.stage), identification: null },
        200,
      )
    }
    const { stage, identification, drawing } = data.scan_tasks
    return c.json(
      {
        id: data.id,
        stage: ScanStage.parse(stage),
        drawing: drawing ? DrawingStage.parse(drawing) : undefined,
        cardId: data.player_cards?.id,
        identification: stage === 'identified' ? Identification.parse(identification) : null,
      },
      200,
    )
  })
  async function withRange(data: unknown) {
    const fields = data && typeof data === 'object' ? data : {}
    const range = 'rangeDigest' in fields ? await publishedRange(fields.rangeDigest) : undefined
    return { ...fields, range }
  }
  app.openapi(pendingCard, async (c) => {
    const { data } = await activeScan(
      c.get('owner'),
      c.req.valid('param').id,
      c.req.valid('query').instanceId,
      'game_day,discovery_locations(latitude,longitude),players!inner(nickname),player_cards!inner(id,created_at,expires_at,species_id,rarity)',
    )
    if (!data?.player_cards) return c.json(scanError('not_found'), 404)
    const pending = data.player_cards
    const { data: species } = await db
      .from('published_scan_species')
      .select('card_profile')
      .eq('species_id', pending.species_id)
      .single()
      .throwOnError()
    const card = PendingCard.parse({
      ...(await withRange(species.card_profile)),
      id: pending.id,
      createdAt: pending.created_at,
      expiresAt: pending.expires_at,
      serverTime: new Date(now()).toISOString(),
      foundOn: data.game_day,
      discovery: data.discovery_locations,
      nickname: data.players.nickname,
      rarity: pending.rarity,
    })

    if (card.discovery) {
      const active = await activeScan(
        c.get('owner'),
        c.req.valid('param').id,
        c.req.valid('query').instanceId,
        'id',
      )
      if (!active.data) return c.json(scanError('not_found'), 404)
      if (!(await authorized(c))) return c.json(scanError('unauthorized'), 401)
    }
    return c.json(card, 200)
  })
  async function authorized(c: Context<PlayerEnv>) {
    const { data } = await db
      .rpc('peek_player_session', { session_hash: c.get('sessionHash') })
      .throwOnError()
    return data && Session.parse(data).player.id === c.get('owner')
  }
  async function readActive(owner: string, id: string, instance: string, key: string) {
    const bytes = await photos.find(key)
    if (!bytes) return null
    // Storage may have been slow enough for a disposition to commit.
    const { data } = await activeScan(owner, id, instance, 'id')
    return data ? bytes : null
  }
  app.openapi(activeIllustration, async (c) => {
    const { data } = await activeScan(
      c.get('owner'),
      c.req.valid('param').id,
      c.req.valid('query').instanceId,
      'player_cards!inner(illustration_key)',
    )
    if (!data?.player_cards) return c.json(scanError('not_found'), 404)
    const bytes = await readActive(
      c.get('owner'),
      c.req.valid('param').id,
      c.req.valid('query').instanceId,
      data.player_cards.illustration_key,
    )
    if (!bytes) return c.json(scanError('not_found'), 404)
    if (!(await authorized(c))) return c.json(scanError('unauthorized'), 401)
    return c.body(bytes, 200, {
      'Content-Type': 'image/png',
    })
  })
  app.openapi(activePhoto, async (c) => {
    const { data } = await activeScan(
      c.get('owner'),
      c.req.valid('param').id,
      c.req.valid('query').instanceId,
      'photo_key',
    )
    if (!data) return c.json(scanError('not_found', c.get('submissionId')), 404)
    if (c.req.valid('query').verify) return c.body(null, 204)
    const bytes = await readActive(
      c.get('owner'),
      c.req.valid('param').id,
      c.req.valid('query').instanceId,
      data.photo_key,
    )
    if (!bytes) return c.json(scanError('not_found'), 404)
    if (!(await authorized(c))) return c.json(scanError('unauthorized'), 401)
    return c.body(bytes, 200, { 'Content-Type': 'image/jpeg' })
  })
  async function decide(
    c: Context<PlayerEnv>,
    id: string,
    key: { instanceId: string; requestId: string },
    action: 'save' | 'discard' | 'check',
  ) {
    if (action === 'check') await catchUp(c.get('owner'))
    const params = {
      owner_id: c.get('owner'),
      session_hash: c.get('sessionHash'),
      browser_id: key.instanceId,
      target: id,
      operation: key.requestId,
    }
    const { data } = await db.rpc('pending_decision', { ...params, action }).throwOnError()
    const value = z
      .union([z.object({ code: z.enum(['unauthorized', 'not_found', 'conflict']) }), CardDecision])
      .parse(data)
    if ('code' in value)
      return c.json(
        scanError(value.code),
        value.code === 'not_found' ? 404 : value.code === 'conflict' ? 409 : 401,
      )
    if (action === 'discard' && value.status === 'discarded')
      await cleanDiscards(id).catch(() => console.warn('Discard cleanup queued', id))
    return c.json(value, 200)
  }
  app.openapi(discardCard, (c) => decide(c, c.req.valid('param').id, c.req.valid('json'), 'discard'))
  app.openapi(saveCard, (c) => decide(c, c.req.valid('param').id, c.req.valid('json'), 'save'))
  app.openapi(cardDecision, (c) => decide(c, c.req.valid('param').id, c.req.valid('query'), 'check'))
  app.openapi(dexCard, async (c) => {
    const owner = c.get('owner')
    await catchUp(owner)
    const { data } = await db
      .rpc('dex_card', {
        owner_id: owner,
        slot: c.req.valid('param').speciesId,
        target: c.req.valid('query').cardId,
      })
      .throwOnError()
    if (!data) return c.json(scanError('not_found'), 404)
    const card = DexCard.parse(await withRange(data))
    if (card.discovery) {
      if (!(await ownedCard(c, card.id)).data) return c.json(scanError('not_found'), 404)
      if (!(await authorized(c))) return c.json(scanError('unauthorized'), 401)
    }
    return c.json(card, 200)
  })
  app.openapi(markRead, async (c) => {
    const { data } = await db
      .rpc('mark_card_read', { owner_id: c.get('owner'), target: c.req.valid('param').id })
      .throwOnError()
    if (!data) return c.json(scanError('not_found'), 404)
    return c.json(ReadMarker.parse(data), 200)
  })
  function ownedCard(c: Context<PlayerEnv>, id: string) {
    return db
      .from('card_collections')
      .select('player_cards!inner(illustration_key,player_scans!inner(photo_key))')
      .eq('card_id', id)
      .eq('player_id', c.get('owner'))
      .maybeSingle()
      .throwOnError()
  }
  async function collectedImage(c: Context<PlayerEnv>, id: string, original: boolean) {
    const { data } = await ownedCard(c, id)
    if (!data) return c.json(scanError('not_found'), 404)
    const card = data.player_cards
    const bytes = await photos.find(original ? card.player_scans.photo_key : card.illustration_key)
    if (!bytes || !(await ownedCard(c, id)).data) return c.json(scanError('not_found'), 404)
    if (!(await authorized(c))) return c.json(scanError('unauthorized'), 401)
    return c.body(bytes, 200, { 'Content-Type': original ? 'image/jpeg' : 'image/png' })
  }
  app.openapi(collectedIllustration, (c) => collectedImage(c, c.req.valid('param').id, false))
  app.openapi(collectedOriginal, async (c) => {
    const id = c.req.valid('param').id
    if (!c.req.valid('query').verify) return collectedImage(c, id, true)
    if (!(await ownedCard(c, id)).data) return c.json(scanError('not_found'), 404)
    return c.body(null, 204)
  })
  return app
}
