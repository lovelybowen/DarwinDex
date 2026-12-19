import sharp from 'sharp'
import type { Illustrate } from '@darwindex/jobs/illustration'

// Fixed synthetic response for the local stack. No other photo enters the request.
export function controlledIllustration(read: (key: string) => Promise<Uint8Array>): Illustrate {
  return async ({ photo, size }) => {
    if (!photo.length) throw new Error('Missing photograph')
    await new Promise((resolve) => setTimeout(resolve, Number(process.env.CONTROLLED_DRAW_MS ?? 2200)))
    return sharp(await read('fixtures/01D.png'))
      .resize(size, size)
      .png()
      .toBuffer()
  }
}
