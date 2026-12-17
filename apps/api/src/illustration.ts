import sharp from 'sharp'
import { z } from 'zod'
import { illustrationPrompt, type Illustrate } from '../../../packages/jobs/illustration.js'
import { database } from './database.js'
import { privatePhotos } from './photos.js'

const claim = z.object({
  key: z.string(),
  scientificName: z.string().min(1),
  model: z.literal('gemini-nano-banana-3'),
  prompt: z.literal('07.1'),
})

export async function illustrateScan(task: string, draw: Illustrate) {
  const db = database()
  const assets = privatePhotos()
  const { data } = await db.rpc('advance_illustration', { task, action: 'claim' }).throwOnError()
  if (!data) return
  // The private object is traceable even if the job stops before issuance.
  const key = 'illustrations/players/' + task
  try {
    const job = claim.parse(data)
    const bytes = await draw({
      callId: task + '/illustration',
      photo: await assets.read(job.key),
      model: job.model,
      size: 1024,
      prompt: illustrationPrompt(job.scientificName),
    })
    const image = sharp(bytes, { limitInputPixels: 1024 * 1024, failOn: 'warning' })
    const metadata = await image.metadata()
    if (metadata.format !== 'png' || metadata.width !== 1024 || metadata.height !== 1024)
      throw new Error('Invalid illustration')
    const clean = await image.png().toBuffer()
    await assets.save(key, clean)
    if (!clean.equals(await assets.read(key))) throw new Error('Illustration readback failed')
  } catch {
    await db.rpc('advance_illustration', { task, action: 'unknown' }).throwOnError()
    return
  }
  // Do not discard a private object on an ambiguous commit outcome.
  await db.rpc('advance_illustration', { task, action: 'ready', asset_key: key }).throwOnError()
}
