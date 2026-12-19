import { z } from 'zod'
import {
  CatalogCandidate,
  CatalogResult,
  scientificName,
  type CatalogInput,
} from '@darwindex/contracts/api/admin'
import type { Json } from '../../database.types.js'
import type { DatabaseClient } from '../../infrastructure/database.js'

const usage = z.object({
  key: z.string().regex(/^[1-9]\d*$/),
  canonicalName: z.string(),
  rank: z.string(),
  status: z.string(),
})
const match = z.object({
  usage: usage.optional(),
  acceptedUsage: usage.optional(),
  diagnostics: z.object({ matchType: z.string(), alternatives: z.array(z.unknown()).optional() }),
})
type Result = z.infer<typeof CatalogResult>
type Input = z.infer<typeof CatalogInput>

async function lookup(query: string): Promise<Pick<Result, 'lookup' | 'candidate'>> {
  try {
    const url = new URL('https://api.gbif.org/v2/species/match')
    url.search = new URLSearchParams({
      scientificName: query,
      strict: 'true',
      verbose: 'true',
      kingdom: 'Animalia',
    }).toString()
    const response = await fetch(url, { signal: AbortSignal.timeout(3500), redirect: 'error' })
    if (!response.ok) return { lookup: 'unavailable' }
    const { usage, acceptedUsage, diagnostics } = match.parse(await response.json())
    if (diagnostics.alternatives?.length) return { lookup: 'ambiguous' }
    if (diagnostics.matchType === 'NONE') return { lookup: 'missing' }
    const accepted = acceptedUsage ?? usage
    if (
      usage?.rank !== 'SPECIES' ||
      accepted?.rank !== 'SPECIES' ||
      diagnostics.matchType !== 'EXACT' ||
      accepted?.status !== 'ACCEPTED' ||
      usage.canonicalName.toLowerCase() !== query.toLowerCase().replace(/ +/g, ' ')
    )
      return { lookup: 'ambiguous' }
    const candidate = {
      scientificName: accepted.canonicalName,
      sourceId: 'gbif:' + accepted.key,
      synonyms: acceptedUsage ? [usage.canonicalName] : [],
      url: 'https://www.gbif.org/species/' + accepted.key,
    }
    return { lookup: 'matched', candidate: CatalogCandidate.parse(candidate) }
  } catch {
    return { lookup: 'unavailable' }
  }
}

export async function identify(db: DatabaseClient, session_hash: string, { query, draft }: Input) {
  const read = async (proposal?: Json, save = false) => {
    const { data } = await db
      .rpc('catalog_identity', { session_hash, query, draft: proposal, save })
      .throwOnError()
    return data ? CatalogResult.parse(data) : null
  }
  const local = await read(draft, !!draft)
  if (local?.status !== 'missing' || draft) return local
  if (/^(?:(?:gbif|inat):[1-9]\d{0,63}|col:[a-z0-9-]{1,64})$/i.test(query)) return local
  if (!scientificName.safeParse(query).success) return { ...local, lookup: 'invalid' as const }
  if (process.env.CONTROLLED_SPECIES) return local
  const remote = await lookup(query)
  if (remote.candidate) {
    const { sourceId, scientificName, synonyms } = remote.candidate
    const checked = await read({
      scientificName,
      synonyms,
      source: { provider: 'gbif', externalId: sourceId.slice(5) },
    })
    if (checked?.status !== 'missing') return checked
  }
  return CatalogResult.parse({ ...local, ...remote })
}

export { registerEditing } from './editing.js'
