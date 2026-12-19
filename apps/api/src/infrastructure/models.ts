import { controlledScans } from '@darwindex/ai/controlled-scans'
import { privatePhotos } from './photos.js'

export function controlledScansEnabled() {
  return (
    process.env.CONTROLLED_SPECIES === 'Felis catus' &&
    !process.env.VERCEL &&
    /^http:\/\/127\.0\.0\.1:56[34]21$/.test(process.env.SUPABASE_URL ?? '') &&
    /^http:\/\/127\.0\.0\.1:56[34]23\/observations$/.test(process.env.R2_BUCKET_URL ?? '')
  )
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
