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

const field = z.string().trim().min(1).max(500)
export const scientificName = z
  .string()
  .trim()
  .max(160)
  .regex(/^[A-Za-z][a-zA-Z-]+(?: +[a-zA-Z-]+){1,3}$/)
export const source = z
  .strictObject({
    provider: z.enum(['gbif', 'inat', 'col']),
    externalId: z
      .string()
      .trim()
      .regex(/^[a-zA-Z0-9-]{1,64}$/),
    url: z.url().max(1024),
    version: field,
    date: z.iso.date(),
    license: field,
    attribution: field,
    processing: field,
  })
  .refine(({ provider, externalId, url }) => {
    if (!URL.canParse(url)) return false
    const { protocol, hostname, username, password, pathname } = new URL(url)
    const domain = { gbif: 'gbif.org', inat: 'inaturalist.org', col: 'catalogueoflife.org' }[provider]
    const segment = pathname.match(/\/(?:species|taxa|taxon)\/([^/]+)/i)?.[1]
    const taxon = provider === 'inat' ? segment?.split('-', 1)[0] : segment
    return (
      (taxon === undefined || taxon.toLowerCase() === externalId.toLowerCase()) &&
      protocol === 'https:' &&
      !username &&
      !password &&
      (hostname === domain || hostname.endsWith('.' + domain)) &&
      (provider === 'col' || /^[1-9]\d*$/.test(externalId))
    )
  })
  .openapi('CatalogSource')

const draft = z
  .strictObject({ scientificName, synonyms: z.array(scientificName).max(50), source })
  .openapi('CatalogDraft')

export const CatalogCandidate = z.strictObject({
  scientificName,
  synonyms: z.array(scientificName),
  sourceId: z.string(),
  url: z.url(),
})

export const CatalogResult = z
  .strictObject({
    status: z.enum(['list', 'missing', 'existing', 'ambiguous', 'created']),
    records: z.array(
      z
        .strictObject({
          speciesId: z.string(),
          scientificName: z.string(),
          synonyms: z.array(z.string()),
          sourceIds: z.array(z.string()),
          source: source.optional(),
          state: z.enum(['draft', 'published', 'paused']),
          matchedBy: z.enum(['source', 'scientificName', 'synonym']).nullable(),
        })
        .openapi('CatalogRecord'),
    ),
    lookup: z.enum(['unavailable', 'ambiguous', 'missing', 'matched', 'invalid']).optional(),
    candidate: CatalogCandidate.optional(),
  })
  .openapi('CatalogResult')

export const CatalogInput = z.strictObject({
  query: z.string().trim().max(160),
  draft: draft.optional(),
})

export const catalogIdentity = createRoute({
  method: 'post',
  path: '/v1/admin/catalog/identity',
  security: [{ admin: [] }],
  request: body(CatalogInput),
  responses: {
    ...errors,
    401: failure('Session ended', 'unauthorized'),
    200: { description: 'Catalog identity check or draft receipt', content: json(CatalogResult) },
  },
})

const categoryFields = z.strictObject({
  en: z.string().trim().min(1).max(80),
  zh: z.string().trim().min(1).max(80),
  icon: z.enum(['paw', 'fish', 'bird', 'turtle']),
  position: z.number().int().min(1).max(9999),
  enabled: z.boolean(),
})
const categoryEdit = categoryFields.extend({ version: z.number().int().positive() })
export const CategoryResult = z
  .strictObject({
    status: z.enum(['ok', 'in_use', 'stale']),
    selected: z.string().nullable(),
    categories: z.array(
      categoryEdit.extend({ id: z.string(), species: z.array(z.string()) }).openapi('Category'),
    ),
  })
  .openapi('CategoryResult')

const protectedErrors = { ...errors, 401: failure('Session ended', 'unauthorized') }
const params = z.object({ id: z.string().min(1).max(200) })
const categories = {
  path: '/v1/admin/categories',
  security: protectedSession.security,
  responses: {
    ...protectedErrors,
    200: { description: 'Categories and current published associations', content: json(CategoryResult) },
  },
}
export const listCategories = createRoute({ ...categories, method: 'get' })
export const createCategory = createRoute({
  ...categories,
  method: 'post',
  request: body(categoryFields.extend({ requestId: z.uuid() })),
  responses: {
    ...categories.responses,
    409: { description: 'Request already used for different settings', content: json(CategoryResult) },
  },
})
export const updateCategory = createRoute({
  ...categories,
  path: '/v1/admin/categories/{id}',
  method: 'patch',
  request: { params, ...body(categoryEdit) },
  responses: {
    ...categories.responses,
    409: { description: 'Category in use or changed', content: json(CategoryResult) },
  },
})

const translation = z
  .strictObject({ en: z.string().max(2000), zh: z.string().max(2000) })
  .openapi('Translation')
const draftContent = z
  .strictObject({
    categoryId: z.string().min(1).max(200).nullable(),
    rarity: z.enum(['common', 'uncommon', 'rare', 'epic', 'legendary']).nullable(),
    name: translation,
    introduction: translation,
    trait: translation,
    stats: z.array(z.number().int().min(1).max(100).nullable()).min(6).max(6),
    facts: z.array(translation).max(10),
    clues: z.array(translation).max(5),
  })
  .openapi('DraftContent')
const revision = z.strictObject({ version: z.number().int().nonnegative(), content: draftContent })
export const DraftResult = revision
  .extend({
    status: z.enum(['ok', 'conflict', 'disabled']),
    ovr: z.number().int().nullable(),
  })
  .openapi('DraftResult')
const drafts = {
  path: '/v1/admin/drafts/{id}',
  security: protectedSession.security,
  responses: {
    ...protectedErrors,
    404: failure('Unknown species', 'missing'),
    200: { description: 'Current manual draft', content: json(DraftResult) },
  },
}
export const readDraft = createRoute({ ...drafts, method: 'get', request: { params } })
export const updateDraft = createRoute({
  ...drafts,
  method: 'patch',
  request: { params, ...body(revision) },
  responses: {
    ...drafts.responses,
    409: {
      description: 'Compare against current draft or replace disabled category',
      content: json(DraftResult),
    },
  },
})

const micros = z.int().nonnegative()
const thresholds = z.array(z.int().min(1).max(100)).min(1).max(100)
const points = z.int().min(0).max(9999)
const gameSettings = z
  .strictObject({
    registration: z.boolean(),
    scanning: z.boolean(),
    allowance: points,
    levelStep: points.min(1),
    rewards: z.strictObject({
      common: points,
      uncommon: points,
      rare: points,
      epic: points,
      legendary: points,
      first: points,
    }),
  })
  .openapi('GameSettings')
export const BudgetChange = z
  .strictObject({
    kind: z.enum(['scan', 'catalog']),
    revision: z.uuid().toLowerCase(),
    requestId: z.uuid().toLowerCase(),
    limitMicros: micros.multipleOf(10000),
    thresholds: thresholds.refine((values) => values.every((v, i) => i === 0 || v > values[i - 1]!)),
    email,
  })
  .refine((value) => value.requestId !== value.revision)
  .openapi('BudgetChange')

const budget = z
  .strictObject({
    revision: z.uuid(),
    limitMicros: micros,
    thresholds,
    email: z.email().nullable(),
    settled: micros,
    reserved: micros,
    reviewing: micros,
    available: micros,
    limited: z.boolean(),
    unknownCalls: micros,
    scans: micros,
    cards: micros,
    manual: micros,
    ledger: z.array(
      z.strictObject({
        step: z.enum(['identification', 'illustration', 'text', 'clues', 'artwork']),
        calls: micros,
        retries: micros,
        reserved: micros,
        settled: micros.nullable(),
        unknown: micros,
      }),
    ),
    alerts: z.array(
      z.strictObject({
        threshold: z.int(),
        sentAt: z.iso.datetime({ offset: true }).nullable(),
        claimed: z.boolean(),
      }),
    ),
  })
  .openapi('DailyBudget')
export const Budgets = z
  .strictObject({
    day: z.iso.date(),
    asOf: z.iso.datetime({ offset: true }),
    scan: budget,
    catalog: budget,
    receipt: z
      .strictObject({
        revision: z.uuid(),
        change: BudgetChange,
        effective: z.literal('immediate'),
        previous: z.strictObject({ limitMicros: micros, thresholds, email: z.email().nullable() }),
      })
      .nullable(),
  })
  .openapi('Budgets')

const budgets = {
  path: '/v1/admin/budgets',
  security: [{ admin: [] }],
  responses: {
    ...errors,
    401: failure('Session ended', 'unauthorized'),
    200: { description: 'UTC budgets in millionths of a US dollar', content: json(Budgets) },
  },
}
export const readBudgets = createRoute({
  ...budgets,
  method: 'get',
  request: { query: z.strictObject({ requestId: z.uuid().optional() }) },
})
export const changeBudget = createRoute({
  ...budgets,
  method: 'post',
  request: body(BudgetChange),
  responses: { ...budgets.responses, 409: failure('Budget changed', 'conflict') },
})

export const SettingsChange = z
  .strictObject({
    ...BudgetChange.shape,
    email: email.nullable(),
    settings: gameSettings.optional(),
  })
  .refine((value) =>
    value.kind === 'scan' ? !!value.settings : !value.settings && value.email !== null,
  )
  .refine((value) => value.requestId !== value.revision)
  .openapi('SettingsChange')
export const SettingsSummary = z
  .strictObject({
    ...Budgets.shape,
    settings: gameSettings,
    receipt: z
      .object({
        revision: z.uuid(),
        change: z.union([SettingsChange, BudgetChange]),
        effective: z.array(
          z.enum([
            'budget_immediate',
            'new_registrations',
            'new_scans',
            'next_game_day',
            'new_cards',
            'next_level',
          ]),
        ),
        previous: z.strictObject({
          limitMicros: micros,
          thresholds,
          email: z.email().nullable(),
          settings: gameSettings.optional(),
        }),
      })
      .nullable(),
  })
  .openapi('SettingsSummary')
const settingsRoute = {
  path: '/v1/admin/settings',
  security: budgets.security,
  responses: {
    ...budgets.responses,
    200: { description: 'Game settings and UTC budgets', content: json(SettingsSummary) },
  },
}
export const readSettings = createRoute({
  ...settingsRoute,
  method: 'get',
  request: { query: z.strictObject({ requestId: z.uuid().optional() }) },
})
export const changeSettings = createRoute({
  ...settingsRoute,
  method: 'patch',
  request: body(SettingsChange),
  responses: { ...settingsRoute.responses, 409: failure('Settings changed', 'conflict') },
})
const image = z.string().min(1).max(700000)
const artwork = z.strictObject({
  silhouette: image.optional(),
  rights: field.optional(),
})
const rangeRecord = z
  .strictObject({
    url: z
      .url()
      .max(1024)
      .refine((url) => {
        const link = new URL(url)
        return link.protocol === 'https:' && !link.username && !link.password
      }),
    version: field,
    date: z.iso.date(),
    license: field,
    attribution: field,
    processing: field,
  })
  .openapi('RangeRecord')
const geojson = z.string().min(1).max(524288)
const assetVersion = z.number().int().nonnegative()
export const AssetChange = z
  .discriminatedUnion('action', [
    z.strictObject({
      action: z.literal('upload'),
      version: assetVersion,
      silhouette: image,
    }),
    z.strictObject({
      action: z.literal('select'),
      version: assetVersion,
      rights: field,
    }),
    z.strictObject({
      action: z.literal('range'),
      version: assetVersion,
      record: rangeRecord,
      geojson,
      verified: z.literal(true),
    }),
    z.strictObject({ action: z.literal('hide'), version: assetVersion }),
  ])
  .openapi('AssetChange')
export const AssetResult = z
  .strictObject({
    status: z.enum(['ok', 'budget', 'conflict']),
    version: assetVersion,
    selected: artwork.nullable(),
    candidate: artwork.nullable(),
    distribution: z
      .strictObject({ record: rangeRecord, digest: z.string(), geojson: geojson.nullable() })
      .nullable(),
    history: z.array(
      z.strictObject({
        id: z.uuid(),
        status: z.enum(['drawing', 'ready', 'failed', 'superseded', 'budget']),
      }),
    ),
  })
  .openapi('AssetResult')
const assets = {
  path: '/v1/admin/drafts/{id}/assets',
  security: protectedSession.security,
  responses: {
    ...protectedErrors,
    404: failure('Unknown species', 'missing'),
    200: { description: 'Draft assets and recent drawing requests', content: json(AssetResult) },
    409: { description: 'Stale assets or insufficient budget', content: json(AssetResult) },
  },
}
export const readAssets = createRoute({ ...assets, method: 'get', request: { params } })
export const changeAssets = createRoute({
  ...assets,
  method: 'post',
  request: { params, ...body(AssetChange) },
})
const bilingual = z.strictObject({
  en: z.string().trim().min(1).max(2000),
  zh: z.string().trim().min(1).max(2000),
})
export const suggestionModules = {
  guide: z.strictObject({ introduction: bilingual, trait: bilingual }),
  facts: z.array(bilingual).min(5).max(10),
  clues: z.array(bilingual).min(3).max(5),
  scores: z.strictObject({
    rarity: draftContent.shape.rarity.unwrap(),
    difficulty: z.array(z.int().min(1).max(5)).length(5),
    weighted: z.number().min(1).max(5),
    stats: z.array(z.int().min(1).max(100)).length(6),
    ovr: z.int().min(1).max(100),
  }),
}
const tier = draftContent.shape.rarity.unwrap()
export const RaritySuggestions = z.array(
  z
    .strictObject({
      record: CatalogResult.shape.records.element,
      name: translation,
      releaseId: z.uuid(),
      version: assetVersion,
      pending: z.boolean(),
      finders: z.int().nonnegative(),
      cards: z.int().nonnegative(),
      current: tier,
      difficulty: suggestionModules.scores.shape.weighted.nullable(),
      suggested: tier,
    })
    .openapi('RaritySuggestion'),
)
export const readRarity = createRoute({
  method: 'get',
  path: '/v1/admin/rarity-suggestions',
  security: protectedSession.security,
  responses: {
    ...protectedErrors,
    200: {
      description: 'Lifetime finders, held cards and provisional difficulty assessment',
      content: json(RaritySuggestions),
    },
  },
})
export const draftRarity = createRoute({
  method: 'post',
  path: '/v1/admin/rarity-suggestions/{id}',
  security: protectedSession.security,
  request: {
    params,
    ...body(z.strictObject({ releaseId: z.uuid(), version: assetVersion, rarity: tier })),
  },
  responses: {
    ...protectedErrors,
    200: {
      description: 'New draft revision for review',
      content: json(z.strictObject({ version: assetVersion })),
    },
    409: failure('Catalog or draft changed', 'conflict'),
  },
})

const preset = z
  .strictObject({ rules: field, prompt: field, skill: field, model: field })
  .openapi('CatalogPreset')
const generate = z
  .strictObject({
    version: assetVersion,
    requestId: z.uuid().toLowerCase(),
    module: z.enum(['all', 'guide', 'facts', 'clues', 'scores']),
  })
  .openapi('GenerationRequest')
export const GenerationResult = z
  .strictObject({
    status: z.enum(['ok', 'budget', 'source', 'conflict']),
    draft: revision.extend({ status: z.literal('ok') }),
    source: source.nullable(),
    receipt: z
      .strictObject({ id: z.uuid(), version: assetVersion, charge: micros.nullable() })
      .nullable(),
    preset,
    job: z
      .strictObject({
        id: z.uuid(),
        version: assetVersion,
        startedAt: z.string(),
        module: generate.shape.module,
        failed: z.array(generate.shape.module.exclude(['all'])),
        source,
        preset,
        status: z.enum(['pending', 'complete']),
        attempt: z.int().positive(),
        charge: micros.nullable(),
        suggestions: z.strictObject(suggestionModules).partial(),
      })
      .nullable(),
  })
  .openapi('GenerationResult')
const suggestions = {
  path: '/v1/admin/drafts/{id}/generate',
  security: protectedSession.security,
  responses: {
    ...protectedErrors,
    404: failure('Unknown species', 'missing'),
    200: { description: 'Latest suggestions and current draft', content: json(GenerationResult) },
    409: { description: 'Review source, budget or draft version', content: json(GenerationResult) },
  },
}
export const readSuggestions = createRoute({ ...suggestions, method: 'get', request: { params } })
export const generateSuggestions = createRoute({
  ...suggestions,
  method: 'post',
  request: { params, ...body(generate) },
})

export const drawAssets = createRoute({
  ...assets,
  path: '/v1/admin/drafts/{id}/draw',
  method: 'post',
  request: {
    params,
    ...body(z.strictObject({ version: assetVersion, requestId: z.uuid().toLowerCase() })),
  },
})

const sample = z.string().regex(/^[a-f0-9]{64}$/)
const samples = z.strictObject({ appearance: sample, pose: sample, lighting: sample, similar: sample })
const decisionFields = z.strictObject({
  version: assetVersion,
  assets: assetVersion,
  revision: assetVersion,
  requestId: z.uuid().toLowerCase(),
  outcome: z.enum(['approve', 'misissued', 'return']),
  checks: z.strictObject({
    identity: z.boolean(),
    translations: z.boolean(),
    scores: z.boolean(),
    artwork: z.boolean(),
    similar: z.boolean(),
    rights: z.boolean(),
    glyphs: z.boolean(),
    previews: z.boolean(),
  }),
  samples: samples.partial(),
  reference: field,
})

const reviewDecision = decisionFields
  .refine(
    (value) =>
      value.outcome !== 'approve' ||
      (Object.values(value.checks).every(Boolean) &&
        samples.safeParse(value.samples).success &&
        new Set(Object.values(value.samples)).size === 4),
  )
  .refine((value) => value.outcome !== 'misissued' || (!!value.samples.similar && !value.checks.similar))
  .openapi('ReviewDecision')

export const ReviewResult = z
  .strictObject({
    version: assetVersion,
    assets: assetVersion,
    revision: assetVersion,
    current: z.boolean(),
    retest: z.boolean(),
    decision: reviewDecision.optional(),
    receipt: reviewDecision.optional(),
    blockers: z.array(
      z.enum([
        'category',
        'source',
        'mapping',
        'correction',
        'reused',
        'language',
        'glyphs',
        'profile',
        'artwork',
        'rights',
        'range',
      ]),
    ),
  })
  .openapi('ReviewResult')
const reviews = {
  path: '/v1/admin/drafts/{id}/review',
  security: protectedSession.security,
  responses: {
    ...protectedErrors,
    404: failure('Unknown species', 'missing'),
    409: {
      description: 'Reload the latest draft and artwork',
      content: json(
        z.strictObject({
          code: z.literal('conflict'),
          version: assetVersion,
          assets: assetVersion,
          revision: assetVersion,
        }),
      ),
    },
    200: { description: 'Review history head and current eligibility', content: json(ReviewResult) },
  },
}
export const readReview = createRoute({ ...reviews, method: 'get', request: { params } })
export const submitReview = createRoute({
  ...reviews,
  method: 'post',
  request: { params, ...body(reviewDecision) },
})

const qualityDecision = decisionFields
  .extend({
    streamlined: z.literal(true).optional(),
    warningsAccepted: z.boolean().optional(),
  })
  .refine((value) =>
    value.streamlined
      ? value.outcome === 'approve' &&
        !Object.keys(value.samples).length &&
        !Object.values(value.checks).some(Boolean)
      : reviewDecision.safeParse(value).success,
  )
  .openapi('QualityDecision')
export const QualityResult = ReviewResult.extend({
  warnings: z.array(z.enum(['repeated', 'clue', 'unverified'])).optional(),
  decision: qualityDecision.optional(),
  receipt: qualityDecision.optional(),
}).openapi('QualityResult')
const quality = {
  ...reviews,
  path: '/v1/admin/drafts/{id}/quality' as const,
  responses: {
    ...reviews.responses,
    200: { description: 'Draft checks and review decisions', content: json(QualityResult) },
  },
}
export const readQuality = createRoute({ ...quality, method: 'get', request: { params } })
export const submitQuality = createRoute({
  ...quality,
  method: 'post',
  request: { params, ...body(qualityDecision) },
})

const instant = z.iso.datetime({ offset: true })
export const FeedbackPage = z
  .strictObject({
    asOf: instant,
    total: z.int().nonnegative(),
    items: z
      .array(
        z
          .strictObject({
            id: z.uuid(),
            playerId: z.uuid(),
            nickname: z.string(),
            email: z.string(),
            createdAt: instant,
            expiresAt: instant,
            message: z.string(),
            card: z
              .string()
              .nullable()
              .refine((id) => id === null || id === 'deleted' || z.uuid().safeParse(id).success),
            attachmentCount: z.int().min(0).max(5),
            attachments: z.array(z.strictObject({ id: z.uuid(), expiresAt: instant })).max(5),
          })
          .openapi('FeedbackItem'),
      )
      .max(7),
  })
  .openapi('FeedbackPage')

export const readFeedback = createRoute({
  method: 'get',
  path: '/v1/admin/feedback',
  security: protectedSession.security,
  request: {
    query: z
      .strictObject({
        player: z.string().trim().max(254).optional(),
        from: instant,
        until: instant,
        page: z.coerce.number().int().min(1).max(1000000).default(1),
      })
      .refine(({ from, until }) => Date.parse(from) < Date.parse(until)),
  },
  responses: {
    ...protectedSession.responses,
    200: { description: 'Newest first, from inclusive until exclusive', content: json(FeedbackPage) },
  },
})

export const readFeedbackImage = createRoute({
  method: 'get',
  path: '/v1/admin/feedback/{id}/attachments/{assetId}',
  security: protectedSession.security,
  request: { params: z.strictObject({ id: z.uuid(), assetId: z.uuid() }) },
  responses: {
    ...protectedSession.responses,
    200: {
      description: 'Current private feedback attachment',
      content: { 'image/jpeg': { schema: { type: 'string', format: 'binary' } } },
    },
    404: failure('Attachment unavailable', 'not_found'),
  },
})

const pick = z.strictObject({ id: z.string().min(1).max(200), revision: z.number().int().positive() })
const selection = z
  .array(pick)
  .min(1)
  .refine((rows) => new Set(rows.map((row) => row.id)).size === rows.length)
const candidate = z.strictObject({ base: assetVersion, selection })
const requestId = z.uuid()
const releaseItem = z
  .object({
    scientific_name: z.string(),
    synonyms: z.array(z.string()),
    source_ids: z.array(z.string()),
    en: z.string(),
    zh: z.string(),
    category_id: z.string().nullable(),
    rarity: z.string().nullable(),
    collecting: z.boolean(),
    card_profile: z.record(z.string(), z.unknown()).nullable(),
  })
  .openapi('ReleaseItem')
export const Releases = z
  .object({
    active: assetVersion,
    availability: z.array(
      z.object({
        id: z.string(),
        en: z.string(),
        zh: z.string(),
        paused: z.boolean(),
        revision: assetVersion,
      }),
    ),
    history: z.array(
      z.object({
        id: requestId,
        target: assetVersion.nullable(),
        version: assetVersion,
        publisher: z.uuid(),
        at: z.string(),
        count: assetVersion,
      }),
    ),
    drafts: z.array(
      pick.extend({
        name: translation,
        scientific: z.string(),
        rarity: draftContent.shape.rarity.unwrap(),
        prior: draftContent.shape.rarity,
      }),
    ),
  })
  .openapi('Releases')
export const Publication = candidate
  .extend({
    id: requestId,
    active: assetVersion,
    publisher: z.uuid(),
    at: z.string().nullable(),
    status: z.enum(['preview', 'published', 'blocked', 'failed']),
    blockers: z.array(
      z.object({
        id: z.string(),
        reason: z.enum([...ReviewResult.shape.blockers.element.options, 'base', 'review']),
      }),
    ),
    manifest: z
      .array(z.object({ id: z.string(), before: releaseItem.nullable(), after: releaseItem }))
      .nullable(),
  })
  .openapi('Publication')
const releases = {
  security: protectedSession.security,
  responses: {
    ...protectedErrors,
    404: failure('Unknown release', 'missing'),
    409: failure('Selection differs from preview', 'conflict'),
    200: { description: 'Complete catalog and publication receipt', content: json(Publication) },
  },
}
export const listReleases = createRoute({
  security: releases.security,
  path: '/v1/admin/releases',
  method: 'get',
  responses: {
    ...protectedErrors,
    200: { description: 'Reviewed drafts and published versions', content: json(Releases) },
  },
})
export const previewRelease = createRoute({
  ...releases,
  path: '/v1/admin/release-previews',
  method: 'post',
  request: body(candidate),
})
export const publishRelease = createRoute({
  ...releases,
  path: '/v1/admin/releases',
  method: 'post',
  request: body(candidate.extend({ id: requestId, confirmed: z.literal(true) })),
})
const lookup = { ...releases, method: 'get' as const, request: { params: z.object({ id: requestId }) } }
export const readRelease = createRoute({ ...lookup, path: '/v1/admin/releases/{id}' })

const rollback = z.strictObject({ base: assetVersion, target: z.number().int().positive() })
export const previewRollback = createRoute({
  ...releases,
  path: '/v1/admin/rollback-previews',
  method: 'post',
  request: body(rollback),
})
export const confirmRollback = createRoute({
  ...releases,
  path: '/v1/admin/rollbacks',
  method: 'post',
  request: body(rollback.extend({ id: requestId, confirmed: z.literal(true) })),
})
export const AvailabilityReceipt = z.object({
  requestId,
  at: z.string(),
  status: z.literal('applied'),
})
const availability = {
  security: releases.security,
  method: 'post' as const,
  request: {
    params: z.object({ id: pick.shape.id }),
    ...body(
      z.strictObject({
        base: assetVersion,
        revision: assetVersion,
        requestId,
        confirmed: z.literal(true),
      }),
    ),
  },
  responses: {
    ...protectedErrors,
    404: failure('Species unavailable', 'missing'),
    409: failure('Availability changed', 'conflict'),
    200: { description: 'Availability changed', content: json(AvailabilityReceipt) },
  },
}
export const pauseSpecies = createRoute({ ...availability, path: '/v1/admin/species/{id}/pause' })
export const resumeSpecies = createRoute({ ...availability, path: '/v1/admin/species/{id}/resume' })

const cursor = z
  .string()
  .max(80)
  .refine((value) => z.tuple([instant, z.uuid()]).safeParse(value.split('|')).success)
const after = cursor.optional()
const access = z.enum(['active', 'disabled', 'all'])
const playerParams = z.strictObject({ id: z.uuid() })
const missing = failure('Player or card unavailable', 'not_found')
const playerInfo = z.object({
  id: z.uuid(),
  nickname: z.string(),
  email: z.string(),
  disabled: z.boolean(),
  joinedAt: instant,
  lastLoginAt: instant.nullable(),
  level: z.number(),
  cards: z.number(),
})
const labels = z.object({ en: z.string(), zh: z.string() })
const saved = z.object({
  cursor,
  scanId: z.uuid(),
  receivedAt: instant,
  readyAt: instant,
  savedAt: instant,
  cardId: z.uuid(),
  name: labels,
  outcome: z.enum(['manual', 'automatic']),
})
export const AdminPlayers = z
  .object({
    first: z.number(),
    total: z.number(),
    filters: z.object({ q: z.string(), access, days: z.number() }),
    items: z.array(playerInfo.extend({ cursor, remaining: z.number() })),
  })
  .openapi('AdminPlayers')
export const AdminPlayer = playerInfo
  .extend({
    accessVersion: z.uuid(),
    xp: z.number(),
    progress: z.number(),
    nextLevelXp: z.int().positive(),
    streak: z.number(),
    longest: z.number(),
    species: z.number(),
    timeZone: z.string(),
    grants: z.number(),
    returned: z.number(),
    balance: z.object({
      remaining: z.number(),
      allowance: z.number(),
      dailyRemaining: z.number(),
      extraRemaining: z.number(),
      used: z.number(),
      resetAt: instant,
    }),
    first: z.number(),
    total: z.number(),
    items: z.array(
      saved.extend({
        name: labels.nullable(),
        readyAt: instant.nullable(),
        savedAt: instant.nullable(),
        cardId: z.uuid().nullable(),
        outcome: z.enum([
          'manual',
          'automatic',
          'deleted',
          'discarded',
          'pending',
          'processing',
          'no_card',
        ]),
        xp: z.number(),
      }),
    ),
  })
  .openapi('AdminPlayer')
export const AdminDex = z
  .object({
    id: z.uuid(),
    nickname: z.string(),
    cards: z.number(),
    speciesFilter: z.string(),
    species: z.array(z.object({ id: z.string(), name: labels })),
    first: z.number(),
    total: z.number(),
    items: z.array(saved.extend({ rarity: draftContent.shape.rarity.unwrap() })),
  })
  .openapi('AdminDex')

export const listPlayers = createRoute({
  method: 'get',
  path: '/v1/admin/players',
  security: protectedSession.security,
  request: {
    query: z.strictObject({
      q: z.string().trim().max(254).optional(),
      access: access.default('all'),
      days: z.enum(['0', '7', '30', '90']).default('0'),
      after,
    }),
  },
  responses: {
    ...protectedSession.responses,
    200: { description: 'Current accounts, newest first', content: json(AdminPlayers) },
  },
})
export const readPlayer = createRoute({
  method: 'get',
  path: '/v1/admin/players/{id}',
  security: protectedSession.security,
  request: { params: playerParams, query: z.strictObject({ after }) },
  responses: {
    ...protectedSession.responses,
    200: { description: 'Account and recent scans', content: json(AdminPlayer) },
    404: missing,
  },
})
function containsCoordinates(text: string) {
  if (
    /(?:经度|纬度|坐标|位置|北纬|南纬|东经|西经|\b(?:gps|lat(?:itude)?|lng|lon(?:gitude)?)\b)\s*[:=]?\s*[-+]?\d|\d\s*°|\b[nsew]\s*[:=]?\s*[-+]?\d+\.\d+|\d\.\d+\s*[nsew]\b/i.test(
      text,
    )
  )
    return true
  const pairs =
    /(?<![\d.])(?=([-+]?\d{1,3}(?:\.\d+)?)\s*[,;、/|\s]\s*([-+]?\d{1,3}(?:\.\d+)?)(?!\d|\.\d))/g
  const withoutDates = text.replace(
    /(?<![\d.])(?:\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/]\d{1,2}[-/]\d{4})(?!\d|\.\d)/g,
    '#',
  )
  for (const pair of withoutDates.matchAll(pairs)) {
    const first = Math.abs(Number(pair[1]))
    const second = Math.abs(Number(pair[2]))
    if (Math.min(first, second) <= 90 && Math.max(first, second) <= 180) return true
  }
  return false
}

function safeGrantReason(value: string) {
  const text = value
    .normalize('NFKC')
    .replace(/[−﹣–—]/g, '-')
    .replace(/[\p{Cf}"'`]/gu, '')
    .trim()
  const basic = text.match(/\bbasic\s+([a-z0-9+/]{4,}={0,2})/i)?.[1]
  if (basic && /[A-Z0-9+/=]/.test(basic)) return false
  const credential =
    /\bbearer\s+\S|(?:authorization|cookie|token|password|secret|api[_ -]?key|otp|admin|player|密码|口令|验证码|密钥|令牌|凭据)\s*(?:[:=]|是|为)\s*\S|(?:验证码|密码|口令|密钥|令牌|凭据|\b(?:otp|verification code))\s*[a-z0-9]|\beyJ[\w-]+\.[\w-]+\.[\w-]+|[a-f0-9]{64}|\bsk-[\w-]+/i
  return (
    text.length > 0 &&
    !text.includes('\0') &&
    !/https?:\/\/|data:image/i.test(text) &&
    !containsCoordinates(text) &&
    !credential.test(text)
  )
}

function auditGrantReason(value: string | null) {
  if (!value || !safeGrantReason(value)) return null
  const text = value.normalize('NFKC').replace(/\p{Cf}/gu, '')
  if (/@|(?:password|secret|token|api[_ -]?key)\s+\S+/i.test(text)) return null
  const masked = text.replace(/(?<!\d)\d{6}(?!\d)/g, '******')
  return masked === text ? value : masked
}

export const ScanGrant = z
  .strictObject({
    requestId,
    operator: email,
    before: z.int().min(0).max(2147483647),
    quantity: z.int().positive().max(2147483647),
    reason: field.refine(safeGrantReason),
    resetAt: instant,
  })
  .openapi('ScanGrant')
export const GrantResult = z
  .object({
    receipt: ScanGrant.omit({ operator: true }).extend({
      auditId: z.uuid(),
      after: z.number(),
      reason: field.transform((value) => auditGrantReason(value) ?? '******'),
    }),
    balance: AdminPlayer.shape.balance,
    grants: z.number(),
  })
  .openapi('GrantResult')
const grants = {
  path: '/v1/admin/players/{id}/grants',
  security: protectedSession.security,
  responses: {
    ...protectedSession.responses,
    200: { description: 'Original grant receipt and current balance', content: json(GrantResult) },
    404: missing,
    409: failure('Request or preview changed', 'conflict'),
  },
}
export const grantScans = createRoute({
  ...grants,
  method: 'post',
  request: { params: playerParams, ...body(ScanGrant) },
})
export const readScanGrant = createRoute({
  ...grants,
  method: 'get',
  request: { params: playerParams, query: z.strictObject({ requestId }) },
})
export const PlayerAccessResult = z
  .object({ disabled: z.boolean(), auditId: z.uuid() })
  .openapi('PlayerAccessResult')
const playerAccess = {
  method: 'post' as const,
  security: protectedSession.security,
  request: {
    params: playerParams,
    ...body(z.strictObject({ operator: email, accessVersion: z.uuid() })),
  },
  responses: {
    ...protectedSession.responses,
    200: { description: 'Effective player access', content: json(PlayerAccessResult) },
    404: missing,
    409: failure('Player access changed', 'conflict'),
  },
}
export const disablePlayer = createRoute({ ...playerAccess, path: '/v1/admin/players/{id}/disable' })
export const restorePlayer = createRoute({ ...playerAccess, path: '/v1/admin/players/{id}/restore' })
export const readPlayerDex = createRoute({
  method: 'get',
  path: '/v1/admin/players/{id}/dex',
  security: protectedSession.security,
  request: {
    params: playerParams,
    query: z.strictObject({ species: z.string().max(200).optional(), after }),
  },
  responses: {
    ...protectedSession.responses,
    200: { description: 'Current holdings and source scans', content: json(AdminDex) },
    404: missing,
  },
})
export const readCardArt = createRoute({
  method: 'get',
  path: '/v1/admin/cards/{id}/illustration',
  security: protectedSession.security,
  request: { params: playerParams },
  responses: {
    ...protectedSession.responses,
    200: {
      description: 'Current card illustration',
      content: { 'image/png': { schema: { type: 'string', format: 'binary' } } },
    },
    404: missing,
  },
})

const batchPath = '/v1/admin/batches'
const batchId = z.object({ id: z.uuid() })
const line = z.int().min(1).max(100)
const batchRow = z
  .strictObject({
    line,
    name: z.string(),
    state: z.enum([
      'queued',
      'missing',
      'conflict',
      'duplicate',
      'budget',
      'partial',
      'pending',
      'ready',
    ]),
    species: CatalogResult.shape.records.element.optional(),
    failed: z.array(generate.shape.module.exclude(['all'])),
    superseded: z.boolean(),
    calls: z.array(
      z.strictObject({
        id: z.uuid(),
        module: generate.shape.module,
        reserved: micros.nullable(),
        charge: micros.nullable(),
        status: z.enum(['budget', 'pending', 'complete']),
      }),
    ),
  })
  .openapi('BatchRow')
export const Batch = z
  .strictObject({
    id: z.uuid(),
    number: z.int(),
    submitted: z.string(),
    total: z.int(),
    ready: z.int(),
    running: z.int(),
    skipped: z.int(),
    failed: z.int(),
    rows: z.array(batchRow),
  })
  .openapi('Batch')
export const BatchHistory = z.strictObject({ batches: z.array(Batch), preset }).openapi('BatchHistory')
export const BatchAction = z
  .union([
    z.strictObject({
      requestId: z.uuid().toLowerCase(),
      line,
      receipt: z.uuid(),
      module: generate.shape.module,
    }),
    z.strictObject({ requestId: z.uuid().toLowerCase(), line, draft }),
    z.strictObject({ requestId: z.uuid().toLowerCase(), line }),
  ])
  .openapi('BatchAction')
const batchRoute = {
  security: protectedSession.security,
  responses: {
    ...protectedErrors,
    200: { description: 'Batch progress with original call receipts', content: json(Batch) },
    404: failure('Unknown batch', 'missing'),
    409: failure('Check original request or newer task', 'conflict'),
  },
}
export const Library = z.array(
  z
    .strictObject({
      record: CatalogResult.shape.records.element,
      name: translation,
      category: z.string().nullable(),
      rarity: draftContent.shape.rarity,
      stats: draftContent.shape.stats.nullable(),
      image: z.string().nullable(),
      version: assetVersion,
      assets: assetVersion,
      pending: z.boolean(),
      running: z.boolean(),
    })
    .openapi('LibraryEntry'),
)
export const readLibrary = createRoute({
  method: 'get',
  path: '/v1/admin/library',
  security: protectedSession.security,
  responses: {
    ...protectedErrors,
    200: { description: 'Current species and draft summaries', content: json(Library) },
  },
})
export const listBatches = createRoute({
  method: 'get',
  path: batchPath,
  security: protectedSession.security,
  responses: {
    ...protectedErrors,
    200: {
      description: 'Submitted batches, newest first, without row details',
      content: json(BatchHistory),
    },
  },
})
const batchNames = z.array(z.string().trim().min(1).max(160)).min(1).max(100)
export const BatchEstimate = z
  .strictObject({
    matched: z.int(),
    duplicates: z.int(),
    unresolved: z.array(z.string()),
    reserveMicros: micros,
  })
  .openapi('BatchEstimate')
export const estimateBatch = createRoute({
  method: 'post',
  path: '/v1/admin/batch-estimates',
  security: protectedSession.security,
  request: body(z.strictObject({ names: batchNames })),
  responses: {
    ...protectedErrors,
    200: { description: 'Local matches and maximum provision', content: json(BatchEstimate) },
  },
})
export const createBatch = createRoute({
  ...batchRoute,
  method: 'post',
  path: batchPath,
  request: body(
    z.strictObject({
      requestId: z.uuid(),
      automatic: z.boolean().optional(),
      names: batchNames,
    }),
  ),
})
export const readBatch = createRoute({
  ...batchRoute,
  method: 'get',
  path: '/v1/admin/batches/{id}',
  request: { params: batchId },
})
export const retryBatch = createRoute({
  ...batchRoute,
  method: 'post',
  path: '/v1/admin/batches/{id}/retry',
  request: { params: batchId, ...body(BatchAction) },
})

export const readOperation = createRoute({
  ...lookup,
  path: '/v1/admin/operations/{id}',
  responses: {
    ...lookup.responses,
    200: {
      description: 'Publication or draft batch receipt, selected by Accept',
      content: { ...json(Publication), 'application/vnd.darwindex.batch+json': { schema: Batch } },
    },
  },
})

const reasons = z.enum(['no_animal', 'unclear', 'ambiguous', 'outside', 'paused', 'failed'])
const outcomes = AdminPlayer.shape.items.element.shape.outcome
const scanFilters = z.object({
  q: z.string().regex(/^[a-fA-F0-9-]{0,36}$/),
  day: z.union([z.literal(''), z.iso.date()]),
  outcome: z.enum(['', ...outcomes.options, ...reasons.options]),
  species: z.string().max(200),
})
const scanRow = z.object({
  scanId: z.uuid(),
  playerId: z.uuid(),
  cursor,
  receivedAt: instant,
  name: labels.nullable(),
  scientificName: z.string().nullable(),
  speciesId: z.string().nullable(),
  outcome: outcomes,
  deletedAt: instant.nullable(),
  reason: reasons.nullable(),
  balance: z.enum(['used', 'reserved', 'returned', 'carryover']),
  paid: micros.nullable(),
  unknown: micros,
  reviewing: micros.nullable(),
  reserved: micros.nullable(),
})
export const AdminScans = z
  .object({
    filters: scanFilters,
    first: micros,
    total: micros,
    species: z.array(z.string()),
    items: z.array(scanRow),
  })
  .openapi('AdminScans')
export const AdminScan = scanRow
  .extend({
    nickname: z.string(),
    timeZone: z.string(),
    gameDay: z.iso.date(),
    creditDay: z.iso.date().nullable(),
    allowance: z.enum(['free', 'extra']),
    stage: z.string(),
    settledAt: instant.nullable(),
    cardId: z.uuid().nullable(),
    readyAt: instant.nullable(),
    savedAt: instant.nullable(),
    discardedAt: instant.nullable(),
    readable: z.boolean(),
    cleanedAt: instant.nullable(),
    budgetDay: z.iso.date().nullable(),
    initialMicros: micros.nullable(),
    reconciledAt: instant.nullable(),
    calls: z.array(
      z.object({
        step: z.enum(['identification', 'illustration']),
        attempt: z.int().positive(),
        model: z.string(),
        status: z.enum(['prepared', 'sent', 'unknown', 'not_sent', 'rejected', 'failed', 'saved']),
        sentAt: instant.nullable(),
        reportedAt: instant.nullable(),
        actualMicros: micros.nullable(),
        billing: z.enum(['reserved', 'reviewing', 'settled']),
      }),
    ),
  })
  .openapi('AdminScan')
export const listScans = createRoute({
  method: 'get',
  path: '/v1/admin/scans',
  security: protectedSession.security,
  request: { query: scanFilters.partial().extend({ after }).strict() },
  responses: {
    ...protectedSession.responses,
    200: { description: 'Observations by UTC receipt and ID', content: json(AdminScans) },
  },
})
const scanRequest = {
  method: 'get',
  security: protectedSession.security,
  request: { params: playerParams },
} as const
const scanResponses = { ...protectedSession.responses, 404: failure('Scan unavailable', 'not_found') }
export const readScan = createRoute({
  ...scanRequest,
  path: '/v1/admin/scans/{id}',
  responses: {
    ...scanResponses,
    200: { description: 'Observation, decisions and model attempts', content: json(AdminScan) },
  },
})
const binary = { schema: { type: 'string', format: 'binary' } } as const
export const readScanOriginal = createRoute({
  ...scanRequest,
  path: '/v1/admin/scans/{id}/original',
  responses: {
    ...scanResponses,
    200: { description: 'Audited original', content: { 'image/jpeg': binary } },
  },
})
export const readScanIllustration = createRoute({
  ...scanRequest,
  path: '/v1/admin/scans/{id}/illustration',
  responses: {
    ...scanResponses,
    200: { description: 'Available scan illustration', content: { 'image/png': binary } },
  },
})

const count = z.int().nonnegative()
export const Dashboard = z
  .strictObject({
    asOf: z.iso.datetime({ offset: true }),
    firstDay: z.iso.date(),
    day: z.iso.date(),
    registered: count,
    yesterday: count,
    activity: z.strictObject({ dau: count, mau: count, returned: count }),
    processing: z.strictObject({
      received: count,
      finished: count,
      identified: count,
      generated: count,
      illustrations: count,
      illustrated: count,
      seconds: z.number().nullable(),
      exceptions: count,
    }),
    cohort: z.strictObject({
      made: count,
      manual: count,
      automatic: count,
      discarded: count,
      pending: count,
      cancelled: count,
    }),
    saves: z.strictObject({
      total: count,
      held: count,
      manual: count,
      automatic: count,
      todayManual: count,
      todayAutomatic: count,
    }),
    trend: z.array(
      z.strictObject({
        day: z.iso.date(),
        players: count,
        scans: count,
        settled: micros.nullable(),
        unknown: count,
        reserved: micros,
      }),
    ),
    top: z
      .array(
        z.strictObject({
          id: z.string(),
          en: z.string().nullable(),
          zh: z.string().nullable(),
          players: count,
        }),
      )
      .max(10),
    feedback: count,
    latestFeedback: z.iso.datetime({ offset: true }).nullable(),
    scan: budget,
    catalog: budget,
  })
  .openapi('Dashboard')
export const readDashboard = createRoute({
  method: 'get',
  path: '/v1/admin/dashboard',
  security: [{ admin: [] }],
  request: { query: z.strictObject({ days: z.enum(['7', '30']) }) },
  responses: {
    ...errors,
    401: failure('Session ended', 'unauthorized'),
    200: {
      description:
        'UTC trends and top species through asOf. Processing by receipt, conversion by card creation and saves by collection. Costs in USD micros.',
      content: json(Dashboard),
    },
  },
})

export const GrowthDashboard = z
  .strictObject({
    ...Dashboard.shape,
    growth: z.strictObject({
      previous: z.strictObject({
        players: count.nullable(),
        active: count.nullable(),
        scans: count.nullable(),
        saves: count.nullable(),
      }),
      days: z.array(
        z.strictObject({
          day: z.iso.date(),
          active: count.nullable(),
          firstCards: count.nullable(),
          returned7: count.nullable(),
          registered7: count.nullable(),
        }),
      ),
    }),
  })
  .openapi('GrowthDashboard')

export const readGrowthDashboard = createRoute({
  method: 'get',
  path: '/v1/admin/dashboard/growth',
  security: readDashboard.security,
  request: readDashboard.request,
  responses: {
    ...readDashboard.responses,
    200: {
      description:
        'Dashboard with UTC growth counts aligned to trend dates. Previous counts end at the same UTC time yesterday. Missing coverage yields null.',
      content: json(GrowthDashboard),
    },
  },
})

const activityAction = z.enum([
  'original',
  'grant',
  'disable',
  'restore',
  'settings',
  'publish',
  'rollback',
  'pause',
  'resume',
])
const activityPolicy = z
  .object({
    limitMicros: micros,
    thresholds,
    settings: gameSettings.optional(),
  })
  .openapi('ActivityPolicy')
const eventFields = {
  at: instant,
  actor: z.uuid().nullable(),
  object: z.string().nullable(),
  id: z.string(),
  success: z.boolean(),
  outcome: z.enum([
    'viewed',
    'applied',
    'published',
    'saved',
    'denied',
    'unauthorized',
    'missing',
    'unavailable',
    'not_found',
    'conflict',
    'blocked',
    'failed',
  ]),
}
const activityItem = z
  .discriminatedUnion('action', [
    z.object({ ...eventFields, action: z.enum(['original', 'disable', 'restore']) }),
    z.object({
      ...eventFields,
      action: z.literal('grant'),
      before: z.int().nullable(),
      after: z.int().nullable(),
      quantity: z.int().nullable(),
      resetAt: instant.nullable(),
      reason: z.string().nullable().transform(auditGrantReason),
    }),
    z.object({
      ...eventFields,
      action: z.literal('settings'),
      revision: z.uuid(),
      savedRevision: z.uuid().nullable(),
      before: activityPolicy,
      requested: activityPolicy,
      emailChanged: z.boolean(),
    }),
    z.object({
      ...eventFields,
      action: z.enum(['publish', 'rollback']),
      base: z.int(),
      target: z.int().nullable(),
      count: z.int(),
    }),
    z.object({ ...eventFields, action: z.enum(['pause', 'resume']), base: z.int(), revision: z.int() }),
  ])
  .openapi('ActivityItem')
export const ActivityPage = z
  .object({
    asOf: instant,
    total: z.int().nonnegative(),
    items: z.array(activityItem).max(8),
  })
  .openapi('ActivityPage')
export const readActivity = createRoute({
  method: 'get',
  path: '/v1/admin/activity',
  security: protectedSession.security,
  request: {
    query: z
      .strictObject({
        actor: z
          .string()
          .trim()
          .regex(/^[a-fA-F0-9-]{1,36}$/)
          .optional(),
        object: z
          .string()
          .trim()
          .regex(/^[a-zA-Z0-9_-]{1,80}$/)
          .optional(),
        action: activityAction.optional(),
        result: z.enum(['success', 'failure']).optional(),
        from: instant,
        until: instant,
        page: z.coerce.number().int().min(1).max(1000000).default(1),
      })
      .refine(({ from, until }) => Date.parse(from) < Date.parse(until)),
  },
  responses: {
    ...protectedSession.responses,
    200: {
      description: 'Administrator activity within 365 days, from inclusive until exclusive',
      content: json(ActivityPage),
    },
  },
})
