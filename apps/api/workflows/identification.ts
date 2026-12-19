import { sleep } from 'workflow'
import { identifyScan, illustrateScan } from '../src/modules/scans/index.js'

async function identify(id: string) {
  'use step'
  return identifyScan(id)
}

async function illustrate(id: string) {
  'use step'
  return illustrateScan(id)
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
