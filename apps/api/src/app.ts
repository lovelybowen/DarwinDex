import { OpenAPIHono, z } from '@hono/zod-openapi'
import { createClient } from '@supabase/supabase-js'
import { cors } from 'hono/cors'
import { HTTPException } from 'hono/http-exception'
import {
  authorize,
  journal,
  Journal,
  receive,
  Observation,
  Ticket,
} from '../../../packages/contracts/observations.js'
import { privatePhotos } from './photos.js'
import type { Database } from './database.types.js'

const settings = z.object({
  SUPABASE_URL: z.url(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
  H5_ORIGIN: z.url(),
})

type Row = Database['public']['Tables']['observations']['Row']
function receipt(row: Pick<Row, 'id' | 'status' | 'received_at'>) {
  return { id: row.id, status: row.status, receivedAt: row.received_at }
}

export function createApp() {
  const env = settings.parse(process.env)
  const photos = privatePhotos()
  const db = createClient<Database>(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const app = new OpenAPIHono<{ Variables: { guest: string } }>({
    defaultHook: (result, c) => {
      if (!result.success) return c.json({ code: 'invalid_request' }, 400)
    },
  })
  app.use('*', cors({ origin: env.H5_ORIGIN, allowMethods: ['GET', 'POST'] }))
  app.use('/v1/*', async (c, next) => {
    c.header('Cache-Control', 'private, no-store')
    const token = c.req.header('Authorization')?.match(/^Bearer (\S+)$/i)?.[1]
    if (!token) return c.json({ code: 'unauthorized' }, 401)
    const { data, error } = await db.auth.getUser(token)
    if (error || !data.user) return c.json({ code: 'unauthorized' }, 401)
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
    return Boolean(data)
  }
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
    return c.json(Observation.parse(receipt(data)), 200)
  })
  return app
}
