// Self-contained browser review. No credential, EXIF, raw model response or transport metadata.
import { cardData, lab } from './card-data.mjs'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const local = (name) => new URL(name, import.meta.url)
const asset = (name) => new URL(name, lab)
const asData = (file, mime) => 'data:' + mime + ';base64,' + readFileSync(file).toString('base64')
const text = (name) => readFileSync(local(name), 'utf8')
const cards = ['09', '03', '47'].map((id) => cardData(id))
if (existsSync(asset('timing.json'))) cards.unshift(cardData('09', true))
const qr = JSON.parse(readFileSync(asset('qr.json')))
assert(
  qr.url === 'https://darwindex.example/' &&
    qr.matrix.length === 33 &&
    qr.matrix.every((row) => /^[01]{33}$/.test(row)),
)
const bundle = {
  cards,
  qr,
  brand: asData(asset('brand.svg'), 'image/svg+xml'),
  lin: asData(local('../card-detail/dr-lin.png'), 'image/png'),
}
const fonts = [
  ['Press', local('../card-detail/fonts/PressStart2P-Regular.ttf')],
  ['VT', local('../card-detail/fonts/VT323-Regular.ttf')],
  ['Field', local('../card-detail/fonts/FieldPixel.otf')],
  ['Unifont', asset('extra.otf')],
]
  .map(
    ([name, path]) =>
      '@font-face{font-family:' +
      name +
      ';src:url(' +
      asData(path, 'font/' + (path.pathname.endsWith('ttf') ? 'ttf' : 'otf')) +
      ')}',
  )
  .join('\n')
const html = text('card-lab.html')
  .replace('/* FONTS */', () => fonts)
  .replace('/* BUNDLE */ null', () => JSON.stringify(bundle).replaceAll('<', '\\u003c'))
  .replace('/* ART */', () => text('card-art.js'))
  .replace('/* PLAYER */', () => text('card-player.js'))
assert(!html.includes('/* BUNDLE */') && !html.includes('GEMINI_API_KEY'))
writeFileSync(asset('index.html'), html, { mode: 0o600 })
console.log('Offline card lab ready', cards.length)
