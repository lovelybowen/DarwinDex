import { z } from 'zod'
import { identifyPhoto, type Identify } from './identification.js'
import { illustrationPrompt, type Illustrate } from './illustration.js'

type ScanStep = 'identification' | 'illustration'
export type CallResult = 'saved' | 'unknown' | 'not_sent' | 'rejected' | 'failed'

type Invoice = { provider: string; amount: number; units: Record<string, number> }
type Reply =
  | { state: 'unknown' | 'failed' | 'rejected' }
  | { state: 'identified'; candidate: unknown }
  | { state: 'illustrated'; bytes: Uint8Array }

export type ScanReceipts = {
  lookup: (ref: string) => Promise<Reply>
  invoice: (ref: string) => Promise<Invoice | null>
}

export class RejectedUnbilled extends Error {}
export class PermanentScanFailure extends Error {}

type Candidate = Awaited<ReturnType<typeof identifyPhoto>> | null
type Store = {
  prepare(task: string, phase: ScanStep): Promise<unknown>
  read(key: string): Promise<Uint8Array>
  claim(task: string, ref: string): Promise<boolean>
  report(task: string, ref: string, outcome: CallResult, candidate: Candidate): Promise<number>
  saveIllustration(task: string, bytes: Uint8Array): Promise<void>
}

const drawing = z.object({
  key: z.string(),
  scientificName: z.string().min(1),
  model: z.literal('gemini-nano-banana-3'),
  prompt: z.literal('07.1'),
})

export function scanJobs(store: Store) {
  async function run(
    task: string,
    phase: ScanStep,
    execute: (ref: string, photo: Uint8Array, job: unknown) => Promise<Candidate>,
  ) {
    const data = await store.prepare(task, phase)
    if (!data) return 0
    if (typeof data === 'object' && 'wait' in data && typeof data.wait === 'number') return data.wait
    const { ref, key } = z.object({ ref: z.string(), key: z.string() }).parse(data)
    let outcome: CallResult = 'not_sent'
    let candidate: Candidate = null
    try {
      const photo = await store.read(key)
      if (!(await store.claim(task, ref))) return 0
      outcome = 'unknown'
      candidate = await execute(ref, photo, data)
      outcome = 'saved'
    } catch (error) {
      if (error instanceof RejectedUnbilled) outcome = 'rejected'
      if (error instanceof PermanentScanFailure) outcome = 'failed'
    }
    return store.report(task, ref, outcome, candidate)
  }

  return {
    identify(task: string, identify: Identify) {
      return run(task, 'identification', (ref, photo) => identifyPhoto(task, photo, identify, ref))
    },
    illustrate(task: string, draw: Illustrate) {
      return run(task, 'illustration', async (callId, photo, data) => {
        const job = drawing.parse(data)
        const bytes = await draw({
          callId,
          photo,
          model: job.model,
          size: 1024,
          prompt: illustrationPrompt(job.scientificName),
        })
        await store.saveIllustration(task, bytes)
        return null
      })
    },
  }
}
