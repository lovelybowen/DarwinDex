import { controlledIdentification } from '../../../packages/ai/controlled-identification.js'
import { identifyScan, controlledScansEnabled } from '../src/identification.js'

async function identify(id: string) {
  'use step'
  if (!controlledScansEnabled()) throw new Error('Controlled model disabled')
  await identifyScan(id, controlledIdentification)
}

export async function identifyPlayerScan(id: string) {
  'use workflow'
  await identify(id)
}
