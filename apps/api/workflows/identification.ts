import { sleep } from 'workflow'
import { identifyFixture, illustrateFixture } from '../src/controlled-scans.js'
import { illustrateScan } from '../src/illustration.js'
import { identifyScan, controlledScansEnabled } from '../src/identification.js'

async function identify(id: string) {
  'use step'
  if (!controlledScansEnabled()) throw new Error('Controlled model disabled')
  return identifyScan(id, identifyFixture)
}

async function illustrate(id: string) {
  'use step'
  if (!controlledScansEnabled()) throw new Error('Controlled model disabled')
  return illustrateScan(id, illustrateFixture)
}

export async function identifyPlayerScan(id: string) {
  'use workflow'
  let delay = await identify(id)
  while (delay > 0) {
    await sleep(delay)
    delay = await identify(id)
  }
  delay = await illustrate(id)
  while (delay > 0) {
    await sleep(delay)
    delay = await illustrate(id)
  }
}
