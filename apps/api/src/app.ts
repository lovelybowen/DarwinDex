import { authorizedTick, recoveryTick, type Recovery } from './recovery.js'
import { adminLogin } from './admin.js'
import { playerLogin } from './login.js'
import { OpenAPIHono, z } from '@hono/zod-openapi'
import { database } from './database.js'
import { cors } from 'hono/cors'
import { HTTPException } from 'hono/http-exception'
import {
  authorize,
  journal,
  illustration,
  discoveries,
  progress,
  Collection,
  Discovery,
  Journal,
  receive,
  Observation,
  Ticket,
} from '../../../packages/contracts/observations.js'
import { privatePhotos } from './photos.js'
import type { Database } from './database.types.js'

const settings = z.object({
  H5_ORIGIN: z.url(),
  ADMIN_ORIGIN: z.url().optional(),
})

type Row = Database['public']['Tables']['observations']['Row']
function receipt(row: Pick<Row, 'id' | 'status' | 'received_at'>) {
  return { id: row.id, status: row.status, receivedAt: row.received_at }
}

export function createApp(
  startTask?: (id: string) => Promise<void>,
  now = Date.now,
  startScan?: (id: string) => Promise<void>,
  recovery?: Recovery,
) {
  const env = settings.parse(process.env)
  const photos = privatePhotos()
  const db = database()
  async function dispatch(id: string, retry = true): Promise<void> {
    if (!startTask) return
    try {
      const { data } = await db
        .from('pending_tasks')
        .select('stage')
        .eq('observation_id', id)
        .eq('stage', 'queued')
        .is('dispatched_at', null)
        .maybeSingle()
        .throwOnError()
      if (!data) return
      await startTask(id)
      await db
        .from('pending_tasks')
        .update({ dispatched_at: new Date().toISOString() })
        .eq('observation_id', id)
        .throwOnError()
    } catch {
      // Recheck the durable task once. Further attempts require submission replay.
      if (retry) return dispatch(id, false)
      console.warn('Discovery dispatch pending')
    }
  }
  const app = new OpenAPIHono<{ Variables: { guest: string } }>({
    defaultHook: (result, c) => {
      if (!result.success) return c.json({ code: 'invalid_request' }, 400)
    },
  })
  app.post('/internal/scan-recovery', async (c) => {
    if (!recovery || !authorizedTick(c.req.header('Authorization'))) return c.notFound()
    const result = await recoveryTick(recovery)
    return c.json(result, result.errors ? 503 : 200)
  })
  if (env.ADMIN_ORIGIN) app.route('/', adminLogin(env.ADMIN_ORIGIN, now))
  app.use(
    '*',
    cors({ origin: env.H5_ORIGIN, credentials: true, allowMethods: ['GET', 'POST', 'DELETE'] }),
  )
  app.route('/', playerLogin(env.H5_ORIGIN, now, startScan))
  app.use('/v1/*', async (c, next) => {
    c.header('Cache-Control', 'private, no-store')
    const token = c.req.header('Authorization')?.match(/^Bearer (\S+)$/i)?.[1]
    if (!token) return c.json({ code: 'unauthorized' }, 401)
    const { data, error } = await db.auth.getUser(token)
    if (error || !data.user?.is_anonymous) return c.json({ code: 'unauthorized' }, 401)
    c.set('guest', data.user.id)
    await next()
  })
  app.onError((error, c) => {
    if (error instanceof HTTPException && (error.status === 400 || error.status === 415))
      return c.json({ code: 'invalid_request' }, 400)
    return c.json({ code: 'unavailable' }, 503)
  })
  async function eligible(guest: string) {
    const { data } = await db
      .from('eligible_guests')
      .select('owner_id')
      .eq('owner_id', guest)
      .maybeSingle()
      .throwOnError()
    if (!data) return false
    const { data: intake } = await db
      .from('guest_intake')
      .select('closed_at')
      .eq('source_version', 'guest-v0')
      .single()
      .throwOnError()
    return intake.closed_at === null
  }
  function history(guest: string) {
    return db
      .from('observations')
      .select(
        'id,receivedAt:received_at,pending_tasks!inner(stage,species(id,scientificName:scientific_name,zh,en,traitZh:trait_zh,traitEn:trait_en),card:cards(id,issuedAt:issued_at))',
      )
      .eq('owner_id', guest)
      .order('received_at', { ascending: false })
  }
  type Entry = Awaited<ReturnType<typeof history>>['data']
  function discovery({ id, receivedAt, pending_tasks }: NonNullable<Entry>[number]) {
    const { stage, species, card } = pending_tasks
    return Discovery.parse({
      id,
      receivedAt,
      stage: stage === 'recognized' ? 'drawing' : stage,
      species,
      card,
    })
  }
  app.openapi(discoveries, async (c) => {
    const { data } = await history(c.get('guest')).throwOnError()
    return c.json(Collection.parse({ observations: data.map(discovery) }), 200)
  })
  app.openapi(progress, async (c) => {
    const { data } = await history(c.get('guest'))
      .eq('id', c.req.valid('param').id)
      .maybeSingle()
      .throwOnError()
    if (!data) return c.json({ code: 'not_found' }, 404)
    return c.json(discovery(data), 200)
  })
  app.openapi(illustration, async (c) => {
    const { data } = await db
      .from('cards')
      .select('artwork_key,pending_tasks!inner(observations!inner(owner_id))')
      .eq('id', c.req.valid('param').id)
      .eq('pending_tasks.observations.owner_id', c.get('guest'))
      .maybeSingle()
      .throwOnError()
    if (!data) return c.json({ code: 'not_found' }, 404)
    return c.body(await photos.read(data.artwork_key), 200, { 'Content-Type': 'image/png' })
  })
  app.openapi(journal, async (c) => {
    const { data } = await db
      .from('observations')
      .select('id, received_at, status')
      .eq('owner_id', c.get('guest'))
      .order('received_at', { ascending: false })
      .throwOnError()
    return c.json(Journal.parse({ observations: data.map(receipt) }), 200)
  })
  app.openapi(authorize, async (c) => {
    const guest = c.get('guest')
    if (!(await eligible(guest))) return c.json({ code: 'ineligible' }, 403)
    const putUrl = await photos.sign(guest, c.req.valid('json'))
    return c.json(Ticket.parse({ putUrl }), 200)
  })
  app.openapi(receive, async (c) => {
    const guest = c.get('guest')
    const upload = c.req.valid('json')
    const { data: prior } = await db
      .from('observations')
      .select('id, status, received_at, upload_sha256, upload_bytes')
      .eq('owner_id', guest)
      .eq('submission_id', upload.submissionId)
      .maybeSingle()
      .throwOnError()
    if (prior) {
      if (prior.upload_sha256 !== upload.sha256 || prior.upload_bytes !== upload.bytes) {
        return c.json({ code: 'conflict' }, 409)
      }
      await dispatch(prior.id)
      return c.json(Observation.parse(receipt(prior)), 200)
    }
    if (!(await eligible(guest))) return c.json({ code: 'ineligible' }, 403)
    if (!(await photos.accept(guest, upload))) return c.json({ code: 'invalid_upload' }, 422)
    const { data, error } = await db
      .rpc('receive_observation', {
        guest,
        submission: upload.submissionId,
        digest: upload.sha256,
        size_bytes: upload.bytes,
      })
      .single()
    if (error?.code === '42501') return c.json({ code: 'ineligible' }, 403)
    if (error?.code === '23505') return c.json({ code: 'conflict' }, 409)
    if (error) throw error
    const saved = Observation.parse(receipt(data))
    await dispatch(saved.id)
    return c.json(saved, 200)
  })
  return app
}
