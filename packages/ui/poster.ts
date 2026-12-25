import { axes, overall } from './stats'
import type { Tier } from './rarity'
import { rarity } from './rarity'

export type Poster = {
  english: boolean
  art: string
  name: string
  scientificName: string
  tier: Tier
  stats: number[]
  traits: string
  fact: string
  by: string
  nickname: string
  date: string
}

// Public samples omit player identity and the share link.
type Sample = Omit<Poster, 'nickname' | 'date' | 'by'> & {
  sample: true
  credit?: Pick<Poster, 'by' | 'nickname' | 'date'>
  artRegion?: readonly [x: number, y: number, size: number]
}

const stars = { common: 1, uncommon: 2, rare: 3, epic: 4, legendary: 5 }
const pixel = '"Press Start 2P"'
const latin = 'VT323'
const chinese = 'FieldPixel'

async function image(src: string) {
  const img = new Image()
  img.src = src
  await img.decode()
  return img
}

function frame(ctx: CanvasRenderingContext2D, tone: string, ink: string, count: number) {
  ctx.lineWidth = 20
  ctx.strokeStyle = tone
  ctx.strokeRect(18, 18, 1164, 1564)
  const first = 600 - (count - 1) * 60
  for (const x of [0, 1200]) {
    for (const y of [0, 1600]) {
      ctx.save()
      ctx.translate(x, y)
      ctx.scale(x ? -1 : 1, y ? -1 : 1)
      ctx.fillStyle = tone
      ctx.fill(new Path2D('M28 28H132V44H92V60H76V76H60V92H44V132H28Z'))
      ctx.fillRect(80, 80, 20, 20)
      if (!y) {
        ctx.fillRect(first - 88, 80, 16, 20)
        ctx.globalAlpha = 0.65
        ctx.fillRect(118, 86, first - 206, 8)
      }
      ctx.globalAlpha = 0.72
      ctx.fillStyle = ink
      ctx.fill(new Path2D('M28 28H68V40H40V68H28Z'))
      ctx.restore()
    }
  }
  for (let i = 0; i < count; i++) {
    ctx.save()
    ctx.translate(first + 120 * i, 90)
    ctx.fillStyle = tone
    ctx.fill(
      new Path2D(
        'M-8 -44H8V-28H16V-16H28V-8H44V8H28V16H16V28H8V44H-8V28H-16V16H-28V8H-44V-8H-28V-16H-16V-28H-8Z',
      ),
    )
    ctx.fillStyle = ink
    ctx.globalAlpha = 0.78
    ctx.fill(new Path2D('M-4 -20H4V-8H12V-4H20V4H8V12H4V20H-4V8H-12V4H-20V-4H-8V-12H-4Z'))
    ctx.restore()
  }
}

type Mystery = Pick<Sample, 'sample' | 'english' | 'art'> & {
  tier: 'legendary'
  mystery: true
  artRegion: readonly [x: number, y: number, size: number]
}

export async function drawPoster(data: Poster | Sample | Mystery): Promise<HTMLCanvasElement> {
  const { english, tier } = data
  const [art, brand, qr] = await Promise.all([
    image(data.art),
    image('/brand.svg'),
    'sample' in data ? null : image('/homepage.png'),
    ...[pixel, latin, chinese].map(async (face) => {
      const loaded = await document.fonts.load('32px ' + face)
      if (!loaded.length) throw new Error('Missing poster font ' + face)
    }),
  ])
  const canvas = document.createElement('canvas')
  canvas.width = 1200
  canvas.height = 1600
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas unavailable')
  ctx.imageSmoothingEnabled = false
  ctx.textBaseline = 'middle'

  const style = getComputedStyle(document.documentElement)
  const color = (token: string) => style.getPropertyValue('--' + token).trim()
  const tone = color(tier === 'common' ? 'muted' : 'frame-' + tier)
  const ink = color('ink')
  const gold = color('gold')
  const muted = color('muted')
  const heading = english ? pixel : 'bold'
  const body = english ? latin : chinese

  const text = (
    value: string,
    face: string,
    size: number,
    box: [number, number, number, number],
    fill = ink,
    align: CanvasTextAlign = 'left',
  ) => {
    const [x, y, width, height] = box
    const words = value.match(/(?:[a-zA-Z0-9'-]+|\S)[.,!?，。！？、]*|\s/gu) ?? []
    const family = face === 'bold' ? chinese : face === 'italic' ? latin : face
    const variant = face === family ? '' : face + ' '
    for (; size > 0; size--) {
      ctx.font = variant + size + 'px ' + family + ', FieldPixel, sans-serif'
      let line = ''
      const rows: string[] = []
      const parts = words.flatMap((word) => (ctx.measureText(word).width > width ? [...word] : word))
      for (const part of parts) {
        if (ctx.measureText(line + part).width > width && line.trim()) {
          rows.push(line.trimEnd())
          line = ''
        }
        if (line || part.trim()) line += part
      }
      rows.push(line)
      const step = size * 1.15
      if (rows.length * step > height || rows.some((row) => ctx.measureText(row).width > width)) continue
      ctx.fillStyle = fill
      ctx.textAlign = align
      const anchor = x + (align === 'center' ? width / 2 : align === 'right' ? width : 0)
      rows.forEach((row, i) =>
        ctx.fillText(row, anchor, y + height / 2 + (i - (rows.length - 1) / 2) * step),
      )
      return
    }
    throw new Error('Poster text does not fit')
  }

  ctx.fillStyle = color('edge')
  ctx.fillRect(0, 0, 1200, 1600)
  const background = ctx.createLinearGradient(70, -360, 490, 800)
  background.addColorStop(0, color('raised'))
  background.addColorStop(1, color('canvas'))
  ctx.fillStyle = background
  ctx.fillRect(34, 34, 1132, 1532)
  frame(ctx, tone, ink, stars[tier])

  ctx.drawImage(brand, 108, 148, 295.2, 62.4)
  const badge = rarity(tier, english).label
  const badgeWidth = badge.length * (english ? 24 : 34) + 44
  ctx.fillStyle = tone
  ctx.beginPath()
  ctx.roundRect(1092 - badgeWidth, 153, badgeWidth, 52, 6)
  ctx.fill()
  text(
    badge,
    heading,
    english ? 24 : 34,
    [1092 - badgeWidth, 153, badgeWidth, 52],
    color('edge'),
    'center',
  )

  if ('mystery' in data) {
    // Keep only the opaque outline. Never paint the original sprite on the poster.
    const [x, y, size] = data.artRegion
    const mask = document.createElement('canvas')
    mask.width = mask.height = size
    const layer = mask.getContext('2d')!
    layer.drawImage(art, x, y, size, size, 0, 0, size, size)
    const pixels = layer.getImageData(0, 0, size, size)
    for (let i = 0; i < pixels.data.length; i += 4) {
      pixels.data[i] = 8
      pixels.data[i + 1] = 13
      pixels.data[i + 2] = 25
      pixels.data[i + 3] = pixels.data[i + 3]! >= 128 ? 255 : 0
    }
    layer.putImageData(pixels, 0, 0)
    const halo = ctx.createRadialGradient(600, 810, 60, 600, 810, 545)
    halo.addColorStop(0, tone)
    halo.addColorStop(0.6, '#e28b2770')
    halo.addColorStop(1, '#e28b2700')
    ctx.fillStyle = halo
    ctx.fillRect(40, 254, 1120, 1100)
    ctx.save()
    ctx.shadowColor = gold
    ctx.shadowBlur = 22
    ctx.shadowOffsetY = -5
    ctx.drawImage(mask, 114, 308, 972, 972)
    ctx.restore()
    text('?', pixel, 114, [500, 775, 200, 150], gold, 'center')
    text('???', pixel, 62, [108, 1320, 984, 80], gold, 'center')
    return canvas
  }
  const { stats } = data
  text(data.name, heading, english ? 46 : 58, [108, 230, 790, 74])
  text(data.scientificName, 'italic', 44, [108, 306, 790, 54], muted)
  text('OVR', latin, 34, [930, 237, 162, 42], ink, 'center')
  text(String(overall(stats)), pixel, 46, [930, 282, 162, 64], gold, 'center')

  ctx.fillStyle = gold
  ctx.fill(new Path2D('M124 381h8v10h4v4h10v8h-10v4h-4v10h-8v-10h-4v-4h-10v-8h10v-4h4z'))
  text(data.traits, body, english ? 46 : 36, [166, 364, 926, 70], gold)
  ctx.fillStyle = tone
  ctx.fillRect(108, 458, 650, 650)
  ctx.fillStyle = color('edge')
  ctx.fillRect(113, 463, 640, 640)
  const scale = 618 / Math.max(art.naturalWidth, art.naturalHeight)
  const w = art.naturalWidth * scale
  const h = art.naturalHeight * scale
  if ('sample' in data && data.artRegion) {
    const [x, y, size] = data.artRegion
    ctx.drawImage(art, x, y, size, size, 124, 474, 618, 618)
  } else {
    ctx.drawImage(art, 433 - w / 2, 783 - h / 2, w, h)
  }

  axes.forEach((axis, i) => {
    const value = stats[i]
    if (value === undefined) throw new Error('Missing stat ' + axis)
    const y = 467 + i * 110
    text(axis, latin, 48, [832, y, 120, 65])
    text(String(value), pixel, 29, [972, y, 120, 65], ink, 'right')
    ctx.fillStyle = color('raised')
    ctx.fillRect(832, y + 64, 260, 19)
    ctx.fillStyle = color('function-top')
    ctx.fillRect(832, y + 64, (260 * value) / 100, 19)
  })

  ctx.beginPath()
  ctx.roundRect(110, 1153, 980, 178, 18)
  ctx.fillStyle = color('check-fill')
  ctx.fill()
  ctx.strokeStyle = color('field-border')
  ctx.lineWidth = 4
  ctx.stroke()
  ctx.save()
  ctx.translate(134, 1212)
  ctx.scale(2.5, 2.5)
  ctx.fillStyle = gold
  ctx.fill(
    new Path2D(
      'M9 3h6v2h3v3h1v5h-2v2h-2v3H9v-3H7v-2H5V8h1V5h3zM9 19h6v2H9zm2 3h2v1h-2zM0 9h3v2H0zm21 0h3v2h-3zM2 3h2v2H2zm18 0h2v2h-2zM11 0h2v2h-2z',
    ),
  )
  ctx.fillStyle = ink
  ctx.fill(new Path2D('M9 6h4v2h-3v3H8V8h1Z'))
  ctx.restore()
  text(data.fact, body, english ? 42 : 34, [225, 1178, 831, 128])

  ctx.fillStyle = color('panel-highlight')
  ctx.fillRect(108, 1362, 984, 3)
  if ('sample' in data) {
    const { credit } = data
    if (credit) {
      text(credit.by + ' ' + credit.nickname, heading, english ? 25 : 35, [108, 1382, 540, 132])
      text(credit.date, body, english ? 44 : 35, [662, 1382, 430, 132], muted, 'right')
    } else {
      text(
        english ? 'OFFICIAL EXAMPLE' : '官方样例',
        heading,
        english ? 30 : 40,
        [108, 1382, 984, 132],
        muted,
        'center',
      )
    }
    return canvas
  }
  text(data.by + ' ' + data.nickname, heading, english ? 25 : 35, [108, 1374, 470, 70])
  text(data.date, body, english ? 44 : 32, [108, 1449, 470, 58], muted)
  text('www.darwindex.app', latin, 42, [610, 1382, 320, 132], ink, 'right')
  ctx.drawImage(qr!, 960, 1382, 132, 132)
  return canvas
}
