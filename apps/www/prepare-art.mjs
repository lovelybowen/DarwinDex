// Offline only. Regenerate the checked-in derivatives when the original WebP files change.
import { mkdir, readdir } from 'node:fs/promises'
import sharp from 'sharp'

process.chdir(import.meta.dirname)
const art = 'app/_art'
await mkdir(art + '/cards', { recursive: true })
for (const file of await readdir('public')) {
  if (!/^(forest-.*|valley|moonlit|moonlit-portrait|capybara)\.webp$/.test(file)) continue
  const image = sharp('public/' + file)
  // Canvas sprites and hit targets use original pixel coordinates.
  if (file === 'capybara.webp') image.resize(720)
  await image.avif({ quality: 52, effort: 5 }).toFile(art + '/' + file.replace('.webp', '.avif'))
}

// The footer mask and demo silhouettes only use alpha. Keep all 36 cells pixel-aligned.
const { data, info } = await sharp('public/wildlife.webp').raw().toBuffer({ resolveWithObject: true })
for (let i = 0; i < data.length; i += 4) data.fill(0, i, i + 3)
await sharp(data, { raw: info })
  .webp({ lossless: true })
  .toFile(art + '/silhouettes.webp')

for (const file of await readdir('public/samples/collection')) {
  if (file.endsWith('.webp'))
    await sharp('public/samples/collection/' + file)
      .resize(420)
      .webp({ quality: 86 })
      .toFile(art + '/cards/' + file)
}
