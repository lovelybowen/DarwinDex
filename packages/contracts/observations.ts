import { createRoute, z } from '@hono/zod-openapi'

export const Upload = z
  .strictObject({
    submissionId: z.uuid().toLowerCase(),
    sha256: z.string().regex(/^[0-9a-f]{64}$/),
    bytes: z
      .number()
      .int()
      .positive()
      .max(8 * 1024 * 1024),
  })
  .openapi('Upload')
export type Upload = z.infer<typeof Upload>

export const Observation = z
  .object({
    id: z.uuid(),
    receivedAt: z.iso.datetime({ offset: true }),
    status: z.literal('queued'),
  })
  .openapi('Observation')
export const Journal = z.object({ observations: z.array(Observation) })
export const Ticket = z.object({ putUrl: z.url() })
const content = <T extends z.ZodType>(schema: T) => ({ 'application/json': { schema } })
const request = { body: { required: true, content: content(Upload) } }
const security = [{ visitor: [] }]
const error = (description: string, code: string) => ({
  description,
  content: content(z.object({ code: z.literal(code) })),
})
const failures = {
  400: error('Invalid JSON or fields', 'invalid_request'),
  401: error('Missing or invalid guest session', 'unauthorized'),
  503: error('Try again with the same submission', 'unavailable'),
}
const uploadErrors = {
  ...failures,
  403: error('Guest has no invitation or guest intake is closed', 'ineligible'),
  409: error('Submission already used for another photo', 'conflict'),
}
export const authorize = createRoute({
  method: 'post',
  path: '/v1/uploads',
  security,
  request,
  description: 'PUT the exact location-free image/jpeg to the private URL within 5 minutes.',
  responses: { 200: { description: 'Temporary PUT only', content: content(Ticket) }, ...uploadErrors },
})
export const receive = createRoute({
  method: 'post',
  path: '/v1/observations',
  security,
  request,
  description:
    'Replay the same upload reference for the original receipt. Never change submissionId on retry.',
  responses: {
    200: { description: 'Saved and queued', content: content(Observation) },
    422: error('Missing, incomplete or invalid JPEG', 'invalid_upload'),
    ...uploadErrors,
  },
})
export const journal = createRoute({
  method: 'get',
  path: '/v1/observations',
  security,
  responses: {
    200: { description: 'Own private journal, newest first', content: content(Journal) },
    ...failures,
  },
})

export const Discovery = z
  .object({
    id: z.uuid(),
    receivedAt: z.iso.datetime({ offset: true }),
    stage: z.enum(['queued', 'recognizing', 'drawing', 'ready', 'review', 'stopped']),
    species: z
      .object({
        id: z.string(),
        scientificName: z.string(),
        zh: z.string(),
        en: z.string(),
        traitZh: z.string(),
        traitEn: z.string(),
      })
      .nullable(),
    card: z.object({ id: z.uuid(), issuedAt: z.iso.datetime({ offset: true }) }).nullable(),
  })
  .openapi('Discovery')

export const Collection = z.object({ observations: z.array(Discovery) })
export const discoveries = createRoute({
  method: 'get',
  path: '/v1/discoveries',
  security,
  description:
    'Private journal with current progress. Group completed cards by species id for the field guide.',
  responses: { 200: { description: 'Newest first', content: content(Collection) }, ...failures },
})
const byId = { params: z.object({ id: z.uuid() }) }
const unavailable = error('Not found or not yours', 'not_found')
export const progress = createRoute({
  method: 'get',
  path: '/v1/discoveries/{id}',
  security,
  request: byId,
  description: 'Poll only the current observation. Stop on ready, review (unknown result) or stopped.',
  responses: {
    200: { description: 'Current discovery', content: content(Discovery) },
    404: unavailable,
    ...failures,
  },
})
export const illustration = createRoute({
  method: 'get',
  path: '/v1/cards/{id}/illustration',
  security,
  request: byId,
  responses: {
    200: {
      description: 'Private card artwork',
      content: { 'image/png': { schema: { type: 'string', format: 'binary' } } },
    },
    404: unavailable,
    ...failures,
  },
})
