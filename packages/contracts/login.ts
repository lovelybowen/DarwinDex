import { createRoute, z } from '@hono/zod-openapi'

const json = <T extends z.ZodType>(schema: T) => ({ 'application/json': { schema } })
const body = <T extends z.ZodType>(schema: T) => ({ body: { required: true, content: json(schema) } })
export function loginError<T extends string>(code: T) {
  return { code, retryable: ['wrong_code', 'unavailable', 'rate_limited'].includes(code) }
}
const failure = (description: string, ...codes: [string, ...string[]]) => ({
  description,
  content: json(
    z
      .object({ code: z.enum(codes), retryable: z.boolean(), challengeId: z.uuid().optional() })
      .openapi({ example: loginError(codes[0]) }),
  ),
})
const errors = {
  400: failure('Invalid request or missing declaration', 'invalid_request'),
  403: failure('Wrong origin', 'forbidden'),
  503: failure('Service unavailable', 'unavailable'),
}
const email = z.string().trim().toLowerCase().pipe(z.email().max(254))
export const requestCode = createRoute({
  method: 'post',
  path: '/v1/player/auth/challenges',
  request: body(z.strictObject({ email, language: z.enum(['zh', 'en']), agreed: z.literal(true) })),
  responses: {
    200: {
      description: 'Player sign-in code sent',
      content: json(z.object({ challengeId: z.uuid(), resendAfter: z.number(), expiresIn: z.number() })),
    },
    429: failure('Wait before requesting another code', 'rate_limited'),
    ...errors,
  },
})

export const Player = z
  .strictObject({
    id: z.uuid(),
    nickname: z.string(),
    avatar: z.literal('fox'),
    timeZone: z.string(),
    email: z.email(),
  })
  .openapi('Player')
export const Session = z
  .object({
    player: Player,
    sessionTag: z.string().optional().describe('Non-authorizing tag for detecting a changed cookie'),
    expiresAt: z.iso.datetime({ offset: true }),
    absoluteExpiresAt: z.iso.datetime({ offset: true }),
  })
  .openapi('PlayerSession')
export const verifyCode = createRoute({
  method: 'post',
  path: '/v1/player/auth/sessions',
  request: body(
    z.strictObject({
      email,
      challengeId: z.uuid(),
      agreed: z.literal(true),
      code: z.string().regex(/^\d{6}$/),
      timeZone: z.string().optional(),
    }),
  ),
  responses: {
    ...errors,
    200: { description: 'Signed in with a private player session', content: json(Session) },
    403: failure('Access denied', 'forbidden', 'not_admitted', 'registration_closed', 'disabled'),
    422: failure('Correct the code or request a new one', 'wrong_code', 'expired_code'),
  },
})
const security = [{ player: [] }]
export const getSession = createRoute({
  method: 'get',
  path: '/v1/player/session',
  security,
  request: { headers: z.object({ 'x-player-entry': z.literal('foreground').optional() }) },
  responses: {
    ...errors,
    200: { description: 'Current player', content: json(Session) },
    401: failure('Sign in again', 'unauthorized'),
  },
})
export const endSession = createRoute({
  method: 'delete',
  path: '/v1/player/session',
  security,
  request: { headers: z.object({ 'x-player-session': z.string().optional() }) },
  responses: {
    ...errors,
    403: failure('Wrong origin or session changed', 'forbidden'),
    204: { description: 'Signed out on this device' },
  },
})

const deletionHeaders = z.object({ 'x-player-id': z.uuid() })
const deletionErrors = {
  ...errors,
  401: failure('Sign in again', 'unauthorized'),
  403: failure('Wrong origin or player', 'forbidden'),
}
export const requestDeletion = createRoute({
  method: 'post',
  path: '/v1/player/account/deletion-challenges',
  security,
  request: { headers: deletionHeaders, ...body(z.strictObject({ language: z.enum(['en', 'zh']) })) },
  responses: {
    ...deletionErrors,
    200: {
      description: 'Code sent to the current player',
      content: json(z.object({ challengeId: z.uuid(), resendAfter: z.number() })),
    },
    429: failure('Wait before requesting another code', 'rate_limited'),
  },
})
const confirmation = z.string().regex(/^[a-f0-9]{64}$/)
export const verifyDeletion = createRoute({
  method: 'post',
  path: '/v1/player/account/deletion-verifications',
  security,
  request: {
    headers: deletionHeaders,
    ...body(z.strictObject({ challengeId: z.uuid(), code: z.string().regex(/^\d{6}$/) })),
  },
  responses: {
    ...deletionErrors,
    200: {
      description: 'Review the impact before deciding in this session',
      content: json(
        z.object({
          confirmation,
          revoke: z.literal('all_player_sessions'),
          remove: z.literal('account_and_private_assets'),
          cleanupHours: z.literal(24),
          backupDays: z.literal(7),
        }),
      ),
    },
    422: failure('Correct the code or request another one', 'wrong_code', 'expired_code'),
  },
})
export const decideDeletion = createRoute({
  method: 'post',
  path: '/v1/player/account/deletions',
  security,
  request: {
    headers: deletionHeaders,
    ...body(z.strictObject({ confirmation, decision: z.enum(['keep', 'delete']) })),
  },
  responses: {
    ...deletionErrors,
    204: { description: 'Decision applied and confirmation consumed' },
    422: failure('Verify again before deciding', 'expired_code'),
  },
})
