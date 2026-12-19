import sharp from 'sharp'
import { controlledScans } from '@darwindex/ai/controlled-scans'
import { privatePhotos } from './photos.js'

function localFixtureStorage() {
  return (
    !process.env.VERCEL &&
    /^http:\/\/127\.0\.0\.1:56[34]21$/.test(process.env.SUPABASE_URL ?? '') &&
    /^http:\/\/127\.0\.0\.1:56[34]23\/observations$/.test(process.env.R2_BUCKET_URL ?? '')
  )
}

export function cleanupReceipts() {
  return localFixtureStorage() ? controlledScans(privatePhotos).controlledReceipts : undefined
}

export function controlledScansEnabled() {
  return process.env.CONTROLLED_SPECIES === 'Felis catus' && localFixtureStorage()
}

function requireControlledScans() {
  if (!controlledScansEnabled()) throw new Error('Controlled model disabled')
}

const models = controlledScans(() => {
  requireControlledScans()
  return privatePhotos()
})

export const { identifyFixture, illustrateFixture, controlledReceipts } = models

export function scanModels() {
  requireControlledScans()
  return models
}

export async function controlledArtwork() {
  requireControlledScans()
  const cat = 'M2 2h1v1h1v1h4V3h1V2h1v6H9v1h2v2h1v2h2v-1h1v2h-1v1H3v-1h1V9H3V8H2Z'
  const render = (color: string, face = '') =>
    sharp(
      Buffer.from(
        `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 16 16"><path fill="${color}" d="${cat}"/>${face}</svg>`,
      ),
    )
      .png()
      .toBuffer()
  const illustration = await render('#da8733', '<path fill="#111827" d="M4 6h1v1H4zM7 6h1v1H7z"/>')
  const silhouette = await render('#111827')
  return { illustration, silhouette, charge: 50000 }
}
