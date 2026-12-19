import { z } from 'zod'
import { database } from './infrastructure/database.js'
import { privatePhotos } from './infrastructure/photos.js'
import type { Json } from './database.types.js'

export type ScanStep = 'identification' | 'illustration'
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
  const { data } = await db.rpc('prepare_scan_call', { task, phase }).throwOnError()
  if (!data) return 0
  if (typeof data === 'object' && 'wait' in data && typeof data.wait === 'number') return data.wait
  const { ref, key } = z.object({ ref: z.string(), key: z.string() }).parse(data)
  let outcome: CallResult = 'not_sent'
  let candidate: Json = null
  try {
    const photo = await privatePhotos().read(key)
    const { data: claim } = await db.rpc('send_scan_call', { task, ref }).throwOnError()
    if (!claim) return 0
    outcome = 'unknown'
    candidate = await execute(ref, photo, data)
    outcome = 'saved'
  } catch (error) {
    if (error instanceof RejectedUnbilled) outcome = 'rejected'
    if (error instanceof PermanentScanFailure) outcome = 'failed'
  }
  return reportCall(task, ref, outcome, candidate)
}
