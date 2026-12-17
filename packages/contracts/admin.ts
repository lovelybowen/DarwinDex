import { createRoute, z } from '@hono/zod-openapi'

const json = <T extends z.ZodType>(schema: T) => ({ 'application/json': { schema } })
const body = <T extends z.ZodType>(schema: T) => ({ body: { required: true, content: json(schema) } })
const failure = <T extends [string, ...string[]]>(description: string, ...codes: T) => ({
  description,
  content: json(z.strictObject({ code: z.enum(codes) })),
})
const errors = {
  400: failure('Invalid input', 'invalid_request'),
  403: failure('Access denied', 'forbidden'),
  503: failure('Service unavailable', 'unavailable'),
}
const email = z.string().trim().toLowerCase().pipe(z.email().max(254))
export const requestAdminCode = createRoute({
  method: 'post',
  path: '/v1/admin/auth/challenges',
  request: body(z.strictObject({ email, language: z.enum(['en', 'zh']) })),
  responses: {
    ...errors,
    200: {
      description: 'Admin code sent',
      content: json(
        z.strictObject({ challengeId: z.uuid(), resendAfter: z.number(), expiresIn: z.number() }),
      ),
    },
    429: failure('Wait before requesting another code', 'rate_limited'),
  },
})

export const AdminSession = z
  .strictObject({
    email: z.email(),
    expiresAt: z.iso.datetime({ offset: true }),
    absoluteExpiresAt: z.iso.datetime({ offset: true }),
  })
  .openapi('AdminSession')
const session = { description: 'Current administrator', content: json(AdminSession) }
export const verifyAdminCode = createRoute({
  method: 'post',
  path: '/v1/admin/auth/sessions',
  request: body(z.strictObject({ email, challengeId: z.uuid(), code: z.string().regex(/^\d{6}$/) })),
  responses: {
    ...errors,
    200: session,
    422: failure('Correct the code or request another', 'wrong_code', 'expired_code'),
  },
})

const protectedSession = {
  path: '/v1/admin/session',
  security: [{ admin: [] }],
  responses: { ...errors, 200: session, 401: failure('Session ended', 'unauthorized') },
}
export const readAdmin = createRoute({
  ...protectedSession,
  method: 'get',
  summary: 'Check without extending inactivity deadline',
})
export const touchAdmin = createRoute({
  ...protectedSession,
  method: 'post',
  summary: 'Record administrator activity',
})
export const endAdmin = createRoute({
  method: 'delete',
  path: protectedSession.path,
  security: protectedSession.security,
  responses: { ...errors, 204: { description: 'Signed out' } },
})
