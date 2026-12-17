import { regionalSelection, type RegionalApproval } from './region.js'
import { identifyPhoto, type Identify } from '../../../packages/jobs/identification.js'
import { runScanCall } from './scan-calls.js'

export async function identifyScan(task: string, identify: Identify, approval?: RegionalApproval) {
  return runScanCall(task, 'identification', async (ref, photo) =>
    identifyPhoto(
      task,
      photo,
      async (input) => regionalSelection(task, await identify(input), approval),
      ref,
    ),
  )
}

export function controlledScansEnabled() {
  return (
    process.env.CONTROLLED_SPECIES === 'Felis catus' &&
    !process.env.VERCEL &&
    /^http:\/\/127\.0\.0\.1:56[34]21$/.test(process.env.SUPABASE_URL ?? '') &&
    /^http:\/\/127\.0\.0\.1:56[34]23\/observations$/.test(process.env.R2_BUCKET_URL ?? '')
  )
}
