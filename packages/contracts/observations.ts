import { createRoute, z } from '@hono/zod-openapi'

export const Upload = z
  .strictObject({
    submissionId: z.uuid(),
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
  .strictObject({
    id: z.uuid(),
    receivedAt: z.iso.datetime({ offset: true }),
    status: z.literal('queued'),
  })
  .openapi('Observation')
export const Journal = z.strictObject({ observations: z.array(Observation) })
export const Ticket = z.strictObject({ putUrl: z.url() })
const content = <T extends z.ZodType>(schema: T) => ({ 'application/json': { schema } })
const request = { body: { required: true, content: content(Upload) } }
const security = [{ visitor: [] }]
const error = (description: string, code: string) => ({
  description,
  content: content(z.strictObject({ code: z.literal(code) })),
})
const failures = {
  400: error('Invalid JSON or fields', 'invalid_request'),
  401: error('Missing or invalid guest session', 'unauthorized'),
  503: error('Try again with the same submission', 'unavailable'),
}
const uploadErrors = {
  ...failures,
  403: error('Guest has no invitation', 'ineligible'),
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
