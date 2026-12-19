import { readCatalogRange } from './infrastructure/catalog.js'
import { SpeciesRange } from '@darwindex/contracts/api/scans'

// A ring must close, enclose area and already be split at the date line.
// Otherwise a tiny range can paint most of the world in this projection.
function validRing(ring: number[][]) {
  let twiceArea = 0
  for (let i = 1; i < ring.length; i++) {
    const [x, y] = ring[i - 1]! as [number, number]
    const [u, v] = ring[i]! as [number, number]
    if (Math.abs(x - u) > 180) return false
    twiceArea += x * v - u * y
  }
  return twiceArea !== 0 && ring[0]![0] === ring.at(-1)![0] && ring[0]![1] === ring.at(-1)![1]
}

export function parseRange(text: string) {
  try {
    const feature = SpeciesRange.parse(JSON.parse(text))
    const { source, precision } = feature.properties
    if ([source.en, source.zh, precision.en, precision.zh].some((text) => !text.trim())) return
    if (feature.geometry.coordinates.every((polygon) => polygon.every(validRing))) return feature
  } catch {
    return
  }
}

export async function publishedRange(digest: unknown) {
  if (typeof digest !== 'string') return
  try {
    const bytes = await readCatalogRange(digest)
    if (bytes) return parseRange(new TextDecoder().decode(bytes))
  } catch {
    return
  }
}
