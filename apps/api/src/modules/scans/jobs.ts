import { scanJobs, type CallResult } from '@darwindex/jobs/scans'
import type { Identify } from '@darwindex/jobs/identification'
import { scanModels } from '../../infrastructure/models.js'
import type { Json } from '../../database.types.js'
import { database } from '../../infrastructure/database.js'
import { privatePhotos } from '../../infrastructure/photos.js'
import { regionalSelection, type RegionalApproval } from './region.js'
import { saveIllustration } from './illustration.js'

export async function reportCall(task: string, ref: string, outcome: CallResult, candidate?: Json) {
  const { data } = await database()
    .rpc('report_scan_call', { task, ref, outcome, candidate })
    .throwOnError()
  return data
}

const jobs = scanJobs({
  async prepare(task, phase) {
    const { data } = await database().rpc('prepare_scan_call', { task, phase }).throwOnError()
    return data
  },
  read: (key) => privatePhotos().read(key),
  async claim(task, ref) {
    const { data } = await database().rpc('send_scan_call', { task, ref }).throwOnError()
    return data
  },
  report: reportCall,
  saveIllustration,
})

export function identifyScan(
  task: string,
  identify: Identify = scanModels().identifyFixture,
  approval?: RegionalApproval,
) {
  return jobs.identify(task, async (input) => regionalSelection(task, await identify(input), approval))
}

export function illustrateScan(task: string, draw = scanModels().illustrateFixture) {
  return jobs.illustrate(task, draw)
}
