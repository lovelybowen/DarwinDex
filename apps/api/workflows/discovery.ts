import { guestJobs } from '../src/modules/guest/index.js'

async function recognize(id: string) {
  'use step'
  await guestJobs().recognize(id)
}
async function draw(id: string) {
  'use step'
  await guestJobs().draw(id)
}
export async function discover(id: string) {
  'use workflow'
  await recognize(id)
  await draw(id)
}
