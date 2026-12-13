import type { Models } from '../jobs/discovery.js'

interface Assets {
  read(key: string): Promise<Uint8Array>
  save(key: string, bytes: Uint8Array): Promise<void>
}

export function controlledModels(assets: Assets): Models {
  const scientificName = process.env.CONTROLLED_SPECIES
  if (!scientificName || process.env.VERCEL_ENV === 'production') throw new Error('Test model disabled')
  return {
    async recognize({ photo }) {
      return { clear: photo.length > 0, scientificName }
    },
    async draw({ callId, photo, style }) {
      if (!photo.length) throw new Error('Missing reference')
      await new Promise((resolve) => setTimeout(resolve, Number(process.env.CONTROLLED_DRAW_MS ?? 0)))
      const key = 'illustrations/' + callId + '.png'
      await assets.save(key, await assets.read('fixtures/01D.png'))
      return { key, version: 'controlled-' + style + '-1' }
    },
  }
}
