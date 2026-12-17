import { z } from 'zod'
import { database } from './database.js'
import { privatePhotos } from './photos.js'
import type { Json } from './database.types.js'

export type ScanStep = 'identification' | 'illustration'
export type CallResult = 'saved' | 'unknown' | 'not_sent' | 'rejected' | 'failed'

// Only an explicit rejection with no acceptance AND no charge is retryable.
// Ordinary exceptions (including timeouts) carry no such evidence.
export class RejectedUnbilled extends Error {}
export class PermanentScanFailure extends Error {}

export async function reportCall(task: string, ref: string, outcome: CallResult, candidate?: Json) {
  const { data } = await database()
    .rpc('report_scan_call', { task, ref, outcome, candidate })
    .throwOnError()
  return data
}

export async function runScanCall(
  task: string,
  phase: ScanStep,
  execute: (ref: string, photo: Uint8Array, job: Json) => Promise<Json>,
) {
  const db = database()
  for (;;) {
    const { data } = await db.rpc('prepare_scan_call', { task, phase }).throwOnError()
    if (!data) return
    const { ref, key } = z.object({ ref: z.string(), key: z.string() }).parse(data)
    let outcome: CallResult = 'not_sent'
    let candidate: Json = null
    try {
      const photo = await privatePhotos().read(key)
      const { data: claim } = await db.rpc('send_scan_call', { task, ref }).throwOnError()
      if (!claim) return
      outcome = 'unknown'
      candidate = await execute(ref, photo, data)
      outcome = 'saved'
    } catch (error) {
      if (error instanceof RejectedUnbilled) outcome = 'rejected'
      if (error instanceof PermanentScanFailure) outcome = 'failed'
    }
    const delay = await reportCall(task, ref, outcome, candidate)
    if (!delay) return
    await new Promise((resolve) => setTimeout(resolve, delay))
  }
}
