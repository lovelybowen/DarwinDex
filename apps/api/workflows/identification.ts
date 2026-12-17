import { identifyFixture, illustrateFixture } from '../src/controlled-scans.js'
import { illustrateScan } from '../src/illustration.js'
import { identifyScan, controlledScansEnabled } from '../src/identification.js'

async function identify(id: string) {
  'use step'
  if (!controlledScansEnabled()) throw new Error('Controlled model disabled')
  await identifyScan(id, identifyFixture)
}

async function illustrate(id: string) {
  'use step'
  if (!controlledScansEnabled()) throw new Error('Controlled model disabled')
  await illustrateScan(id, illustrateFixture)
}

export async function identifyPlayerScan(id: string) {
  'use workflow'
  await identify(id)
  await illustrate(id)
}
