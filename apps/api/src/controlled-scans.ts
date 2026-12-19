// Disposable provider simulation. Retain only synthetic answers, independently
// of the business write, so a lost response can be looked up by request id.
import { controlledIllustration } from '../../../packages/ai/controlled-illustration.js'
import { controlledIdentification } from '../../../packages/ai/controlled-identification.js'
import type { Identify } from '../../../packages/jobs/identification.js'
import type { Illustrate } from '../../../packages/jobs/illustration.js'
import { controlledScansEnabled } from './identification.js'
import { privatePhotos } from './infrastructure/photos.js'
import type { Recovery } from './recovery.js'

function fixtures() {
  if (!controlledScansEnabled()) throw new Error('Controlled model disabled')
  return privatePhotos()
}

export const identifyFixture: Identify = async (input) => {
  const store = fixtures()
  const answer = await controlledIdentification(input)
  await store.saveFixtureReceipt(input.callId, Buffer.from(JSON.stringify(answer)))
  return answer
}

export const illustrateFixture: Illustrate = async (input) => {
  const store = fixtures()
  const bytes = await controlledIllustration(store.read)(input)
  await store.saveFixtureReceipt(input.callId, bytes)
  return bytes
}

function isDrawing(ref: string) {
  return ref.split('/')[1] === 'illustration'
}

export const controlledReceipts: Pick<Recovery, 'lookup' | 'invoice'> = {
  async lookup(ref) {
    const bytes = await fixtures().find('fixtures/receipts/' + ref)
    if (!bytes) return { state: 'unknown' }
    if (isDrawing(ref)) return { state: 'illustrated', bytes }
    return { state: 'identified', candidate: JSON.parse(Buffer.from(bytes).toString()) }
  },
  async invoice(ref) {
    if (!(await fixtures().find('fixtures/receipts/' + ref))) return null
    // Synthetic microdollars for exercising holds and settlement, not real prices.
    return {
      provider: 'fixture/' + ref,
      units: { requests: 1 },
      amount: isDrawing(ref) ? 50000 : 1000,
    }
  },
}
