import { createRoute, z } from '@hono/zod-openapi'
import { Ticket, Upload } from './observations.js'

const json = <T extends z.ZodType>(schema: T) => ({ 'application/json': { schema } })
const reply = <T extends z.ZodType>(description: string, schema: T) => ({
  description,
  content: json(schema),
})
export function scanError<T extends string>(code: T, submissionId?: string) {
  return { code, retryable: code === 'unavailable', submissionId }
}
const error = (description: string, ...codes: [string, ...string[]]) =>
  reply(
    description,
    z
      .object({ code: z.enum(codes), retryable: z.boolean(), submissionId: z.uuid().optional() })
      .openapi({ example: scanError(codes[0]) }),
  )
const security = [{ player: [] }]
const headers = z.object({ 'x-player-id': z.uuid().toLowerCase() })
const failures = {
  400: error('Invalid request', 'invalid_request'),
  401: error('Missing or expired player session', 'unauthorized'),
  403: error('Wrong origin or player changed', 'forbidden'),
  503: error('Check the original submission before retrying', 'unavailable'),
}
export const ScanReceipt = z
  .object({
    id: z.uuid(),
    submissionId: z.uuid(),
    receivedAt: z.iso.datetime({ offset: true }),
    status: z.literal('queued'),
    remaining: z.number().int().nonnegative(),
    charged: z.literal(1),
  })
  .openapi('ScanReceipt')
export const ScannerState = z
  .object({
    allowance: z.number().int().nonnegative(),
    dailyRemaining: z.number().int().nonnegative(),
    extraRemaining: z.number().int().nonnegative(),
    used: z.number().int().nonnegative(),
    serverTime: z.iso.datetime({ offset: true }),
    resetAt: z.iso.datetime({ offset: true }),
    remaining: z.number().int().nonnegative(),
    restriction: z.enum(['exhausted', 'paused', 'budget']).nullable(),
    active: z.object(ScanReceipt.shape).nullable(),
    resultId: z.uuid().nullable().optional(),
    unread: z.boolean().optional(),
    returning: z.boolean().optional(),
    nextDeadline: z.iso.datetime({ offset: true }).nullable().optional(),
    collectedToday: z.number().int().nonnegative().optional(),
  })
  .openapi('ScannerState')
export const ScanBalance = ScannerState.pick({
  allowance: true,
  remaining: true,
  dailyRemaining: true,
  extraRemaining: true,
  used: true,
  restriction: true,
  serverTime: true,
  resetAt: true,
}).openapi('ScanBalance')
export const scanBalance = createRoute({
  method: 'get',
  path: '/v1/player/scan-balance',
  security,
  request: { headers },
  responses: {
    200: reply('Current game-day balance without renewing the session', ScanBalance),
    ...failures,
  },
})
export const scanner = createRoute({
  method: 'get',
  path: '/v1/player/scanner',
  security,
  request: { headers, query: z.object({ instanceId: z.uuid().toLowerCase() }) },
  responses: {
    200: reply('Current balance and the active scan in this browser', ScannerState),
    ...failures,
  },
})
export const playerUpload = createRoute({
  method: 'post',
  path: '/v1/player/uploads',
  security,
  request: { headers, body: { required: true, content: json(Upload) } },
  responses: {
    200: reply('PUT the exact location-free JPEG within five minutes. No scan charged.', Ticket),
    409: error('Already accepted. Read the original submission instead.', 'conflict'),
    ...failures,
  },
})
export const submission = createRoute({
  method: 'get',
  path: '/v1/player/submissions/{id}',
  security,
  request: { headers, params: z.object({ id: z.uuid().toLowerCase() }) },
  responses: {
    200: reply('Original receipt including balance at acceptance', ScanReceipt),
    404: error('No receipt for this player', 'not_found'),
    ...failures,
  },
})
export const DiscoveryPoint = z
  .strictObject({
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
  })
  .openapi('DiscoveryPoint')

export const submitScan = createRoute({
  method: 'post',
  path: '/v1/player/observations',
  security,
  request: {
    headers,
    body: {
      required: true,
      content: json(
        z.strictObject({
          ...Upload.shape,
          instanceId: z.uuid().toLowerCase(),
          discovery: DiscoveryPoint.optional().describe(
            'This capture only. Save privately for the owner. No identification consent.',
          ),
        }),
      ),
    },
  },
  responses: {
    200: reply('Accepted once or replayed with original balance', ScanReceipt),
    409: error(
      'Changed content, busy browser or intake refused',
      'conflict',
      'occupied',
      'exhausted',
      'paused',
      'budget',
    ),
    422: error('Missing, corrupt or unsafe JPEG', 'invalid_upload'),
    ...failures,
  },
})
const verifyPhoto = z
  .literal('1')
  .optional()
  .describe('Check access to an already visible original without fetching bytes or renewing the session')
const accessOnly = { description: 'Still authorized to display this photo' }
export const activePhoto = createRoute({
  method: 'get',
  path: '/v1/player/observations/{id}/photo',
  security,
  request: {
    headers,
    params: z.object({ id: z.uuid() }),
    query: z.object({ instanceId: z.uuid(), verify: verifyPhoto }),
  },
  responses: {
    200: {
      description: 'Private active scan for this browser',
      content: { 'image/jpeg': { schema: { type: 'string', format: 'binary' } } },
    },
    204: accessOnly,
    404: error('No active scan here', 'not_found'),
    ...failures,
  },
})

const localized = z.object({ zh: z.string().min(1), en: z.string().min(1) })
export const Identification = z
  .object({
    scientificName: z.string().min(1),
    commonName: localized,
    traits: z.array(localized).min(1).max(2),
    guide: localized,
  })
  .openapi('Identification')

export const activeIllustration = createRoute({
  method: 'get',
  path: '/v1/player/observations/{id}/illustration',
  security,
  request: { headers, params: z.object({ id: z.uuid() }), query: z.object({ instanceId: z.uuid() }) },
  responses: {
    200: {
      description: 'Private illustration for the pending card in this browser',
      content: { 'image/png': { schema: { type: 'string', format: 'binary' } } },
    },
    404: error('No pending card here', 'not_found'),
    ...failures,
  },
})

// Published, antimeridian-split GeoJSON. Even single polygons use MultiPolygon.
const position = z
  .array(z.number().min(-180).max(180))
  .min(2)
  .max(2)
  .refine((pair) => Math.abs(pair[1]!) <= 90)
  .describe('GeoJSON [longitude, latitude] in degrees, latitude from -90 to 90')
export const SpeciesRange = z
  .object({
    type: z.literal('Feature'),
    properties: z.object({ source: localized, precision: localized }),
    geometry: z.object({
      type: z.literal('MultiPolygon'),
      coordinates: z.array(z.array(z.array(position).min(4)).min(1)).min(1),
    }),
  })
  .openapi('SpeciesRange')

export const PendingCard = z
  .object({
    id: z.uuid(),
    createdAt: z.iso.datetime({ offset: true }),
    expiresAt: z.iso.datetime({ offset: true }),
    serverTime: z.iso.datetime({ offset: true }),
    foundOn: z.iso.date(),
    range: SpeciesRange.optional(),
    discovery: z.strictObject(DiscoveryPoint.shape).nullish(),
    nickname: z.string(),
    rarity: z.enum(['common', 'uncommon', 'rare', 'epic', 'legendary']),
    introduction: localized,
    fact: localized,
    stats: z.array(z.number().int().min(1).max(100)).length(6),
  })
  .openapi('PendingCard')

export const pendingCard = createRoute({
  method: 'get',
  path: '/v1/player/observations/{id}/card',
  security,
  request: { headers, params: z.object({ id: z.uuid() }), query: z.object({ instanceId: z.uuid() }) },
  responses: {
    200: reply('Pending individual card in this browser', PendingCard),
    404: error('No pending card here', 'not_found'),
    ...failures,
  },
})

export const ScanOutcome = z
  .object({
    id: z.uuid(),
    reason: z.enum(['no_animal', 'unclear', 'ambiguous', 'outside', 'paused', 'failed']),
    settlement: z.enum(['used', 'returned', 'carryover']),
    species: z
      .object({ scientificName: z.string().min(1), commonName: localized.optional() })
      .nullable(),
  })
  .openapi('ScanOutcome')

export const scanOutcome = createRoute({
  method: 'get',
  path: '/v1/player/observations/{id}/result',
  security,
  request: { headers, params: z.object({ id: z.uuid() }), query: z.object({ instanceId: z.uuid() }) },
  responses: {
    200: reply('Final no-card result and personal settlement for this browser', ScanOutcome),
    404: error('No result here', 'not_found'),
    ...failures,
  },
})

export const DrawingStage = z.enum(['drawing', 'unknown', 'ready'])
export const ScanStage = z.enum([
  'queued',
  'identifying',
  'identified',
  'unconfirmed',
  'outside',
  'paused',
  'failed',
  'unknown',
])
export const scanProgress = createRoute({
  method: 'get',
  path: '/v1/player/observations/{id}',
  security,
  request: { headers, params: z.object({ id: z.uuid() }), query: z.object({ instanceId: z.uuid() }) },
  responses: {
    200: reply(
      'Scan stage, with identification details only for an active confirmed species',
      z
        .object({
          id: z.uuid(),
          stage: ScanStage,
          identification: Identification.nullable(),
          drawing: DrawingStage.optional(),
          cardId: z.uuid().optional(),
        })
        .openapi('ScanProgress'),
    ),
    404: error('No active scan here', 'not_found'),
    ...failures,
  },
})

const cardId = z.object({ id: z.uuid() })
const saveKey = z.strictObject({ instanceId: z.uuid(), requestId: z.uuid() })
export const CollectionReceipt = z
  .object({
    method: z.enum(['manual', 'automatic']),
    collectedAt: z.iso.datetime({ offset: true }),
    gameDay: z.iso.date(),
    commonName: localized,
    rarity: PendingCard.shape.rarity,
    dailyXp: z.number().int().nonnegative(),
    firstDiscovery: z.boolean().optional(),
    firstXp: z.number().int().nonnegative(),
    level: z.number().int().positive(),
    levelUp: z.boolean(),
    progress: z.number().int().nonnegative(),
    nextLevelXp: z.number().int().positive(),
    totalXp: z.number().int().nonnegative(),
    copies: z.number().int().positive(),
    collectedSpecies: z.number().int().nonnegative(),
    openSpecies: z.number().int().nonnegative(),
  })
  .openapi('CollectionReceipt')
export const CardDecision = z
  .object({
    id: z.uuid(),
    status: z.enum(['pending', 'collected', 'discarded']),
    discardedAt: z.iso.datetime({ offset: true }).optional(),
    expiresAt: z.iso.datetime({ offset: true }),
    original: z
      .boolean()
      .describe('This request performed the manual save. Deduplicate playback by card ID.'),
    receipt: CollectionReceipt.nullable(),
    currentCopies: z.number().int().positive().nullable().optional(),
  })
  .openapi('CardDecision')
const decisionResponses = {
  200: reply('Current collection state and original settlement, if any', CardDecision),
  404: error('Card unavailable in this browser', 'not_found'),
  409: error('Request ID already used for another card or action', 'conflict'),
  ...failures,
}
export const saveCard = createRoute({
  method: 'post',
  path: '/v1/player/cards/{id}/save',
  security,
  request: { headers, params: cardId, body: { required: true, content: json(saveKey) } },
  responses: decisionResponses,
})
export const discardCard = createRoute({
  method: 'post',
  path: '/v1/player/cards/{id}/discard',
  security,
  request: {
    headers,
    params: cardId,
    body: { required: true, content: json(saveKey.extend({ confirmed: z.literal(true) })) },
  },
  responses: decisionResponses,
})
export const CardDeletion = z
  .object({ remaining: z.uuid().nullable(), deletedAt: z.iso.datetime({ offset: true }) })
  .openapi('CardDeletion')
export const deleteCard = createRoute({
  method: 'delete',
  path: '/v1/player/cards/{id}',
  security,
  request: {
    headers,
    params: cardId,
    query: z.object({
      confirm: z.literal('delete'),
      requestId: z.uuid(),
      copies: z.coerce.number().int().positive().openapi({ type: 'integer' }),
    }),
  },
  responses: {
    200: reply('Card removed. Current cover of this species or null if unlit', CardDeletion),
    404: error('No owned collection for this card', 'not_found'),
    409: error('Collection changed or request ID reused. Reopen the card', 'conflict'),
    ...failures,
  },
})
export const cardDecision = createRoute({
  method: 'get',
  path: '/v1/player/cards/{id}',
  security,
  request: { headers, params: cardId, query: saveKey },
  responses: decisionResponses,
})
export const collectedIllustration = createRoute({
  method: 'get',
  path: '/v1/player/cards/{id}/illustration',
  security,
  request: { headers, params: cardId },
  responses: {
    200: {
      description: 'Saved illustration belonging to this player',
      content: { 'image/png': { schema: { type: 'string', format: 'binary' } } },
    },
    404: error('No collected card', 'not_found'),
    ...failures,
  },
})

export const collectedOriginal = createRoute({
  method: 'get',
  path: '/v1/player/cards/{id}/original',
  security,
  request: { headers, params: cardId, query: z.object({ verify: verifyPhoto }) },
  responses: {
    200: {
      description: 'Original photo belonging to the player',
      content: { 'image/jpeg': { schema: { type: 'string', format: 'binary' } } },
    },
    204: accessOnly,
    404: error('No collected card', 'not_found'),
    ...failures,
  },
})
export const DexCard = z
  .object({
    ...PendingCard.omit({ createdAt: true, expiresAt: true, serverTime: true }).shape,
    identification: z.object(Identification.shape),
    copies: z.number().int().positive(),
    position: z.number().int().positive(),
    previous: z.uuid().nullable(),
    next: z.uuid().nullable(),
  })
  .openapi('DexCard')
export const dexCard = createRoute({
  method: 'get',
  path: '/v1/player/dex/{speciesId}/cards',
  security,
  request: {
    headers,
    params: z.object({ speciesId: z.uuid().describe('Opaque grid key') }),
    query: z.object({ cardId: z.uuid().optional() }),
  },
  responses: {
    200: reply('Latest or selected individual and its adjacent card IDs, newest first', DexCard),
    404: error('No such owned card in this slot', 'not_found'),
    ...failures,
  },
})
export const ReadMarker = z.object({ unread: z.boolean() }).openapi('ReadMarker')
export const markRead = createRoute({
  method: 'post',
  path: '/v1/player/cards/{id}/read',
  security,
  request: { headers, params: cardId },
  responses: {
    200: reply('Idempotently acknowledge one card and return whether any remain unread', ReadMarker),
    404: error('No owned card', 'not_found'),
    ...failures,
  },
})

const dexSort = z.enum(['recent', 'rarity', 'ovr'])
const dexCursor = z.string().regex(/^[a-f0-9]{32}$/)
export const DexPage = z
  .object({
    serverTime: z.iso.datetime({ offset: true }),
    nextDeadline: z.iso.datetime({ offset: true }).nullable(),
    unread: z.boolean(),
    openSpecies: z.number().int().nonnegative(),
    collectedSpecies: z.number().int().nonnegative(),
    next: dexCursor.nullable(),
    section: z.enum(['open', 'paused']),
    order: dexSort,
    pausedSpecies: z.number().int().nonnegative(),
    restart: z.boolean(),
    entries: z.array(
      z.object({
        key: z.uuid(),
        available: z.boolean(),
        clue: localized.nullable(),
        silhouettePng: z.string().optional(),
        silhouette: z.enum([
          'fish',
          'bird',
          'butterfly',
          'spider',
          'turtle',
          'frog',
          'quadruped',
          'animal',
        ]),
        rarity: PendingCard.shape.rarity,
        coverId: z.uuid().nullable(),
        copies: z.number().int().nonnegative(),
        commonName: localized.nullable(),
        unread: z.boolean(),
      }),
    ),
  })
  .openapi('DexPage')
export const dexPage = createRoute({
  method: 'get',
  path: '/v1/player/dex',
  security,
  request: {
    headers,
    query: z.object({
      after: dexCursor.optional(),
      section: z.enum(['open', 'paused']).optional(),
      q: z.string().trim().max(100).optional(),
      collection: z.enum(['all', 'collected', 'undiscovered']).optional(),
      rarity: PendingCard.shape.rarity.optional(),
      category: z
        .enum([
          'mammals',
          'birds',
          'reptiles',
          'amphibians',
          'fish',
          'insects',
          'arachnids',
          'crustaceans',
          'mollusks',
          'others',
        ])
        .optional(),
      sort: dexSort.optional(),
    }),
  },
  responses: {
    200: reply(
      'Latest owned covers and anonymous open slots. Viewing the grid does not mark cards read.',
      DexPage,
    ),
    ...failures,
  },
})

const count = z.number().int().nonnegative()
export const GrowthSummary = z
  .object({
    today: z.object({
      scans: count.describe('Accepted scans on this account day, including pending and returned scans'),
      used: count,
      returned: count.describe('Refunds and cross-day credits confirmed today, excluding manual grants'),
      xp: count,
      discoveries: count,
      cards: count,
      thumbnails: z.array(z.object({ id: z.uuid(), commonName: localized })).max(4),
    }),
    joinedOn: z.iso.date(),
    serverTime: ScannerState.shape.serverTime,
    nextDeadline: z.iso.datetime({ offset: true }).nullable(),
    resetAt: ScannerState.shape.resetAt,
    allowance: count,
    dailyRemaining: count,
    extraRemaining: count,
    species: count,
    rare: count,
    cards: count,
    unread: z.boolean(),
    level: CollectionReceipt.shape.level,
    totalXp: count,
    progress: count,
    nextLevelXp: CollectionReceipt.shape.nextLevelXp,
    rewards: z.object({
      common: count,
      uncommon: count,
      rare: count,
      epic: count,
      legendary: count,
      first: count,
    }),
    streak: count,
    longest: count,
    days: z
      .array(z.object({ date: z.iso.date(), explored: z.boolean() }))
      .length(7)
      .describe('Oldest first, ending with today in the account time zone'),
  })
  .openapi('GrowthSummary')

export const growthSummary = createRoute({
  method: 'get',
  path: '/v1/player/growth',
  security,
  request: { headers },
  responses: {
    200: reply('Current XP, level, holdings and seven account days', GrowthSummary),
    ...failures,
  },
})

const Official = z.enum(['fox', 'rabbit', 'cat'])
export const PlayerProfile = z
  .object({
    nickname: z.string(),
    avatar: z.union([
      z.strictObject({ official: Official }),
      z.strictObject({ version: z.uuid(), cardId: z.uuid().nullable() }),
    ]),
    cards: z.array(
      z.object({
        id: z.uuid(),
        speciesId: z.uuid(),
        commonName: localized,
        collectedOn: z.iso.date(),
        rarity: PendingCard.shape.rarity,
      }),
    ),
    total: count,
    next: z.uuid().nullable(),
    restart: z.boolean(),
  })
  .openapi('PlayerProfile')

export const readProfile = createRoute({
  method: 'get',
  path: '/v1/player/profile',
  security,
  request: {
    headers,
    query: z.object({ section: z.enum(['rare', 'cards']).optional(), after: z.uuid().optional() }),
  },
  responses: {
    200: reply('Current profile and optional page of owned cards, newest first', PlayerProfile),
    ...failures,
  },
})
export const editProfile = createRoute({
  method: 'patch',
  path: '/v1/player/profile',
  security,
  request: {
    headers,
    body: {
      required: true,
      content: json(
        z.union([
          z.strictObject({
            nickname: z
              .string()
              .trim()
              .min(1)
              .refine((value) => !/[\p{Cc}]/u.test(value)),
          }),
          z.strictObject({
            avatar: z.union([
              z.strictObject({ official: Official }),
              z.strictObject({ cardId: z.uuid() }),
            ]),
          }),
        ]),
      ),
    },
  },
  responses: {
    200: reply('Current nickname and avatar after one change', PlayerProfile),
    404: error('No such owned illustration', 'not_found'),
    ...failures,
  },
})
export const readAvatar = createRoute({
  method: 'get',
  path: '/v1/player/profile/avatar/{version}',
  security,
  request: { headers, params: z.object({ version: z.uuid() }) },
  responses: {
    200: {
      description: 'Current private avatar copy only',
      content: { 'image/png': { schema: { type: 'string', format: 'binary' } } },
    },
    404: error('This avatar is unavailable', 'not_found'),
    ...failures,
  },
})

export const feedbackAttachment = createRoute({
  method: 'post',
  path: '/v1/player/feedback-attachments',
  security,
  request: {
    headers,
    body: { required: true, content: json(z.strictObject({ jpeg: z.string().min(1).max(3000000) })) },
  },
  responses: {
    200: reply('Private image for one submission', z.object({ id: z.uuid() })),
    ...failures,
  },
})
export const submitFeedback = createRoute({
  method: 'post',
  path: '/v1/player/feedback',
  security,
  request: {
    headers,
    body: {
      required: true,
      content: json(
        z.strictObject({
          requestId: z.uuid(),
          message: z
            .string()
            .min(1)
            .refine((value) => value.trim() && !value.includes('\0') && Array.from(value).length <= 500),
          cardId: z.uuid().optional(),
          attachments: z.array(z.uuid()).max(5),
        }),
      ),
    },
  },
  responses: {
    200: reply('Feedback submitted', z.object({ sent: z.literal(true) })),
    404: error('No such collected card', 'not_found'),
    409: error('Request already used for different feedback', 'conflict'),
    ...failures,
  },
})

export const feedbackSource = createRoute({
  method: 'get',
  path: '/v1/player/cards/{id}/feedback-source',
  security,
  request: { headers, params: cardId },
  responses: {
    200: reply(
      'Dex slot for reopening a collected card after a gallery switch',
      z.object({ slot: z.uuid() }),
    ),
    404: error('No such collected card', 'not_found'),
    ...failures,
  },
})
