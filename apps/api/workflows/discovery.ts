import { controlledModels } from '../../../packages/ai/controlled.js'
import { database } from '../src/infrastructure/database.js'
import { privatePhotos } from '../src/infrastructure/photos.js'
import { jobs } from '../src/jobs.js'

function task() {
  const photos = privatePhotos()
  return jobs(database(), photos, controlledModels(photos))
}

async function recognize(id: string) {
  'use step'
  await task().recognize(id)
}
async function draw(id: string) {
  'use step'
  await task().draw(id)
}
export async function discover(id: string) {
  'use workflow'
  await recognize(id)
  await draw(id)
}
