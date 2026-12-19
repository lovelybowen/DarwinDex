import { controlledIdentification } from './controlled-identification.js'
import { controlledIllustration } from './controlled-illustration.js'
import type { Identify } from '@darwindex/jobs/identification'
import type { Illustrate } from '@darwindex/jobs/illustration'
import type { ScanReceipts } from '@darwindex/jobs/scans'

type Assets = {
  read(key: string): Promise<Uint8Array>
  saveFixtureReceipt(ref: string, bytes: Uint8Array): Promise<void>
  findFixtureReceipt(ref: string): Promise<Uint8Array | null>
}

export function controlledScans(fixtures: () => Assets) {
  const identifyFixture: Identify = async (input) => {
    const store = fixtures()
    const answer = await controlledIdentification(input)
    await store.saveFixtureReceipt(input.callId, Buffer.from(JSON.stringify(answer)))
    return answer
  }

  const illustrateFixture: Illustrate = async (input) => {
    const store = fixtures()
    const bytes = await controlledIllustration(store.read)(input)
    await store.saveFixtureReceipt(input.callId, bytes)
    return bytes
  }

  function isDrawing(ref: string) {
    return ref.split('/')[1] === 'illustration'
  }

  const controlledReceipts: ScanReceipts = {
    async lookup(ref) {
      const bytes = await fixtures().findFixtureReceipt(ref)
      if (!bytes) return { state: 'unknown' }
      if (isDrawing(ref)) return { state: 'illustrated', bytes }
      return { state: 'identified', candidate: JSON.parse(Buffer.from(bytes).toString()) }
    },
    async invoice(ref) {
      if (!(await fixtures().findFixtureReceipt(ref))) return null
      return {
        provider: 'fixture/' + ref,
        units: { requests: 1 },
        amount: isDrawing(ref) ? 50000 : 1000,
      }
    },
  }

  return { identifyFixture, illustrateFixture, controlledReceipts }
}
