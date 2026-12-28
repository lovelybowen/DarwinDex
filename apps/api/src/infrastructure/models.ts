import { sampleDrawing } from './catalog-fixtures.js'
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

export async function controlledArtwork(scientificName = '') {
  requireControlledScans()
  const outline = sampleDrawing(scientificName)
  const silhouette = outline
    ? await sharp(outline).resize(256, 256, { kernel: 'nearest' }).png().toBuffer()
    : undefined
  return { silhouette, charge: silhouette ? 50000 : 0 }
}
