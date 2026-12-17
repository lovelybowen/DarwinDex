import { controlledIllustration } from '../../../packages/ai/controlled-illustration.js'
import { illustrateScan } from '../src/illustration.js'
import { privatePhotos } from '../src/photos.js'
import { controlledIdentification } from '../../../packages/ai/controlled-identification.js'
import { identifyScan, controlledScansEnabled } from '../src/identification.js'

async function identify(id: string) {
  'use step'
  if (!controlledScansEnabled()) throw new Error('Controlled model disabled')
  await identifyScan(id, controlledIdentification)
}

async function illustrate(id: string) {
  'use step'
  if (!controlledScansEnabled()) throw new Error('Controlled model disabled')
  await illustrateScan(id, controlledIllustration(privatePhotos().read))
}

export async function identifyPlayerScan(id: string) {
  'use workflow'
  await identify(id)
  await illustrate(id)
}
