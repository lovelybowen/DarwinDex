import sharp from 'sharp'
import { z } from 'zod'
import { illustrationPrompt, type Illustrate } from '../../../packages/jobs/illustration.js'
import { runScanCall } from './scan-calls.js'
import { privatePhotos } from './photos.js'

const claim = z.object({
  key: z.string(),
  scientificName: z.string().min(1),
  model: z.literal('gemini-nano-banana-3'),
  prompt: z.literal('07.1'),
})

export async function illustrateScan(task: string, draw: Illustrate) {
  return runScanCall(task, 'illustration', async (callId, photo, data) => {
    const job = claim.parse(data)
    const bytes = await draw({
      callId,
      photo,
      model: job.model,
      size: 1024,
      prompt: illustrationPrompt(job.scientificName),
    })
    await saveIllustration(task, bytes)
    return null
  })
}

async function validate(bytes: Uint8Array) {
  const image = sharp(bytes, { limitInputPixels: 1024 * 1024, failOn: 'warning' })
  const metadata = await image.metadata()
  if (metadata.format !== 'png' || metadata.width !== 1024 || metadata.height !== 1024)
    throw new Error('Invalid illustration')
  return image.png().toBuffer()
}

export async function saveIllustration(task: string, bytes: Uint8Array) {
  const assets = privatePhotos()
  const key = 'illustrations/players/' + task
  const clean = await validate(bytes)
  await assets.save(key, clean, true)
  if (!clean.equals(await assets.read(key))) throw new Error('Illustration readback failed')
}

export async function savedIllustration(task: string) {
  const bytes = await privatePhotos().find('illustrations/players/' + task)
  if (!bytes) return false
  await validate(bytes)
  return true
}
