import { axes, overall } from './stats'
import type { components } from '@darwindex/contracts/player'
import { rarity } from './rarity'

export type Poster = {
  english: boolean
  art: string
  name: string
  scientificName: string
  tier: components['schemas']['DexCard']['rarity']
  stats: number[]
  traits: string
  fact: string
  nickname: string
  date: string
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

export async function drawPoster(data: Poster): Promise<HTMLCanvasElement> {
  const { english, tier, stats } = data
  const [art, brand, qr] = await Promise.all([
    image(data.art),
    image('/brand.svg'),
    image('/homepage.png'),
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

  ctx.drawImage(brand, 148, 145, 369, 78)
  const badge = rarity(tier, english).label
  const badgeWidth = badge.length * (english ? 29 : 39) + 44
  ctx.fillStyle = tone
  ctx.beginPath()
  ctx.roundRect(1052 - badgeWidth, 155, badgeWidth, 58, 6)
  ctx.fill()
  text(
    badge,
    heading,
    english ? 29 : 39,
    [1052 - badgeWidth, 155, badgeWidth, 58],
    color('edge'),
    'center',
  )

  text(data.name, heading, english ? 52 : 66, [108, 212, 800, 86])
  text(data.scientificName, 'italic', 53, [108, 291, 800, 64], muted)
  text('OVR', latin, 38, [930, 231, 162, 46], ink, 'center')
  text(String(overall(stats)), pixel, 52, [930, 273, 162, 68], gold, 'center')

  ctx.fillStyle = gold
  ctx.fill(new Path2D('M124 372h8v10h4v4h10v8h-10v4h-4v10h-8v-10h-4v-4h-10v-8h10v-4h4z'))
  text(data.traits, body, english ? 53 : 42, [166, 351, 926, 78], gold)
  ctx.fillStyle = tone
  ctx.fillRect(108, 437, 684, 684)
  ctx.fillStyle = color('edge')
  ctx.fillRect(113, 442, 674, 674)
  const scale = 660 / Math.max(art.naturalWidth, art.naturalHeight)
  const w = art.naturalWidth * scale
  const h = art.naturalHeight * scale
  ctx.drawImage(art, 450 - w / 2, 779 - h / 2, w, h)

  axes.forEach((axis, i) => {
    const value = stats[i]
    if (value === undefined) throw new Error('Missing stat ' + axis)
    const y = 440 + i * 116
    text(axis, latin, 56, [832, y, 120, 65])
    text(String(value), pixel, 32, [972, y, 120, 65], ink, 'right')
    ctx.fillStyle = color('raised')
    ctx.fillRect(832, y + 69, 260, 26)
    ctx.fillStyle = color('function-top')
    ctx.fillRect(832, y + 69, (260 * value) / 100, 26)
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
  text(data.fact, body, english ? 47 : 38, [219, 1169, 847, 146])

  ctx.fillStyle = color('panel-highlight')
  ctx.fillRect(108, 1362, 984, 3)
  text(
    (english ? 'Found by ' : '发现者 ') + data.nickname,
    heading,
    english ? 25 : 35,
    [148, 1374, 440, 70],
  )
  text(data.date, body, english ? 44 : 32, [148, 1449, 440, 58], muted)
  text('www.darwindex.app', latin, 42, [600, 1382, 302, 132], ink, 'right')
  ctx.drawImage(qr, 920, 1382, 132, 132)
  return canvas
}
