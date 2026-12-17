import { z } from 'zod'

export type CompareRanges = (
  context: 'wild' | 'pet' | 'captive' | 'transported' | 'held' | 'packaged' | 'unknown',
  candidates: readonly { visualSupport: number; evidence: string; range: readonly string[] }[],
) => number | undefined

export type Identify = (request: {
  callId: string
  photo: Uint8Array
  compareRanges?: CompareRanges
  model: 'gemini-3.5-flash-lite'
  maxOutputTokens: 2048
}) => Promise<unknown>

const pair = (zh: number, en: number) =>
  z.strictObject({
    zh: z
      .string()
      .trim()
      .max(zh)
      .regex(/\p{Script=Han}/u),
    en: z
      .string()
      .trim()
      .max(en)
      .regex(/^[a-zA-Z][a-zA-Z ’'.,?!-]*$/),
  })

const noAnimal = z.strictObject({ clear: z.literal(false), reason: z.literal('no_animal') })
const candidate = z.strictObject({
  clear: z.literal(true),
  subject: z.enum(['single', 'distinct_center']),
  evidence: z.array(z.string().trim().min(1)).min(1),
  sourceId: z.string().trim().min(1),
  scientificName: z.string().trim().min(1).max(160),
  commonName: pair(32, 80).optional(),
  traits: z
    .array(pair(12, 32))
    .min(1)
    .max(2)
    .refine((labels) =>
      (['zh', 'en'] as const).every(
        (lang) => new Set(labels.map((label) => label[lang].toLowerCase())).size === labels.length,
      ),
    ),
  guide: pair(80, 180),
})

export async function identifyPhoto(
  task: string,
  photo: Uint8Array,
  identify: Identify,
  callId = task + '/identification',
  compareRanges?: CompareRanges,
) {
  const output = await identify({
    callId,
    photo,
    model: 'gemini-3.5-flash-lite',
    maxOutputTokens: 2048,
    ...(compareRanges ? { compareRanges } : {}),
  })
  return parseIdentification(output)
}

export function parseIdentification(output: unknown) {
  // A provider error or an empty body is not a negative identification.
  if (
    !output ||
    typeof output !== 'object' ||
    'error' in output ||
    !('clear' in output) ||
    typeof output.clear !== 'boolean'
  ) {
    throw new Error('Identification outcome unknown')
  }
  const absent = noAnimal.safeParse(output)
  if (absent.success) return absent.data
  const result = candidate.safeParse(output)
  return result.success ? result.data : { clear: false }
}
