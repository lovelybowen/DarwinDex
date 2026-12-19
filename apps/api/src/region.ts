import { z } from 'zod'
import { candidate } from '../../../packages/jobs/identification.js'
import { database } from './infrastructure/database.js'

// Only a trusted service may supply this, never the H5 submission. No such
// approval is configured on the live path pending external verification.
export type RegionalApproval = {
  observationId: string
  informed: boolean
  consented: boolean
  verified: boolean
  // Offline coverage including uncertainty. Never reverse geocode remotely.
  areas: (point: { latitude: number; longitude: number }) => readonly string[]
  wildRanges: ReadonlyMap<string, readonly string[]>
}

// Controlled vocabulary for the isolated adapter. Missing or unrecognized
// coverage is not evidence against a candidate.
const areas = new Map([
  ['US-CA', { country: 'United States', state: 'California' }],
  ['US-OR', { country: 'United States', state: 'Oregon' }],
  ['US', { country: 'United States' }],
  ['CA', { country: 'Canada' }],
  ['CA-BC', { country: 'Canada', state: 'British Columbia' }],
])
function commonRegion(codes: readonly string[]) {
  const first = areas.get(codes[0] ?? '')
  if (!first || !codes.every((code) => areas.get(code)?.country === first.country)) return
  return codes.every((code) => code === codes[0]) ? first : { country: first.country }
}

// A single response may offer equally supported alternatives. Only compare
// after the provider has finished producing all bilingual content.
const tie = z.strictObject({
  clear: z.literal(false),
  context: z.literal('wild'),
  alternatives: z
    .array(z.strictObject({ visualSupport: z.number().positive(), answer: candidate }))
    .min(2),
})

export async function regionalSelection(task: string, output: unknown, approval?: RegionalApproval) {
  if (
    approval?.observationId !== task ||
    approval.informed !== true ||
    approval.consented !== true ||
    approval.verified !== true
  )
    return output
  const result = tie.safeParse(output)
  if (!result.success) return output
  const { alternatives } = result.data
  if (!alternatives.every((item) => item.visualSupport === alternatives[0]!.visualSupport)) return output
  try {
    const { data } = await database()
      .from('discovery_locations')
      .select('latitude,longitude')
      .eq('observation_id', task)
      .abortSignal(AbortSignal.timeout(300))
      .maybeSingle()
    if (!data) return output
    const region = commonRegion(approval.areas(data))
    if (!region) return output
    let selection
    for (const { answer } of alternatives) {
      const range = approval.wildRanges.get(answer.sourceId)?.map((code) => areas.get(code))
      if (!range?.length || range.includes(undefined)) return output
      // A country-wide range overlaps every state in it and vice versa.
      if (
        range.some(
          (area) =>
            area?.country === region.country &&
            (!region.state || !area.state || area.state === region.state),
        )
      ) {
        if (selection) return output
        selection = answer
      }
    }
    return selection ?? output
  } catch {
    // Optional context must never interrupt the scan or log the fix.
    return output
  }
}
