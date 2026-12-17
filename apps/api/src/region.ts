import { database } from './database.js'
import type { CompareRanges } from '../../../packages/jobs/identification.js'

// Only a trusted service may supply this, never the H5 submission. No such
// approval is configured on the live path pending external verification.
export type RegionalApproval = {
  observationId: string
  informed: boolean
  consented: boolean
  verified: boolean
  // Offline lookup of all areas consistent with this fix, including
  // uncertainty. No reverse geocoding request or free-form address.
  areas: (point: { latitude: number; longitude: number }) => readonly string[]
}

// Small controlled vocabulary for the isolated adapter. Unknown areas
// cannot be promoted to a confident match at a border.
const areas = new Map([
  ['US-CA', ['United States', 'California']],
  ['US-OR', ['United States', 'Oregon']],
  ['US', ['United States']],
  ['CA', ['Canada']],
  ['CA-BC', ['Canada', 'British Columbia']],
])

function commonRegion(codes: readonly string[]) {
  const first = areas.get(codes[0] ?? '')
  if (!first || !codes.every((code) => areas.get(code)?.[0] === first[0])) return
  return codes.every((code) => code === codes[0]) ? (first[1] ?? first[0]) : first[0]
}

// Expose only a tie-break between visually supported alternatives. The
// adapter receives an index, never place text to echo into a guide or tag.
function comparison(region: string): CompareRanges {
  return (context, candidates) => {
    if (context !== 'wild' || candidates.length < 2) return
    const best = candidates[0]!.visualSupport
    if (!(best > 0) || !candidates.every((c) => c.visualSupport === best && c.evidence.trim())) return
    const index = candidates.findIndex((c) => c.range.includes(region))
    if (index < 0 || candidates.some((c, i) => i !== index && c.range.includes(region))) return
    return index
  }
}

export async function regionalComparison(task: string, approval?: RegionalApproval) {
  if (
    approval?.observationId !== task ||
    approval.informed !== true ||
    approval.consented !== true ||
    approval.verified !== true
  )
    return
  try {
    const { data } = await database()
      .from('discovery_locations')
      .select('latitude,longitude')
      .eq('observation_id', task)
      .abortSignal(AbortSignal.timeout(300))
      .maybeSingle()
    if (!data) return
    const region = commonRegion(approval.areas(data))
    if (region) return comparison(region)
  } catch {
    // Optional context must never interrupt the scan or log the fix.
    return
  }
}
