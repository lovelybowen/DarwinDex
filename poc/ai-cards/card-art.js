// Only display fields may cross into the PNG renderer.
const tiers = [
  ['普通', 'COMMON', '#c4cedb'],
  ['不常见', 'UNCOMMON', '#49e797'],
  ['稀有', 'RARE', '#4eb6ff'],
  ['史诗', 'EPIC', '#c6a1ff'],
  ['传说', 'LEGENDARY', '#ffc439'],
]
const catalogs = {
  'Felis catus': {
    stats: [62, 43, 39, 85, 74, 84],
    intro: [
      '家猫的毛色和花纹变化丰富。它们身体灵活，走路时通常会收起爪子。',
      'Domestic cats have many coat patterns. They usually retract their claws when walking.',
    ],
    fact: [
      '家猫舌头上有朝后的小倒刺，舔毛时就像在用一把小梳子。',
      'Tiny backward-facing hooks on a cat’s tongue act like a comb when it grooms.',
    ],
  },
  'Passer montanus': {
    stats: [35, 22, 28, 87, 58, 66],
    intro: [
      '树麻雀体形小巧，头顶呈栗色。它有短而厚的锥形喙，脸颊上有醒目的黑斑。',
      'This small sparrow has a chestnut cap, a short, sturdy bill and a dark spot on each cheek.',
    ],
    fact: [
      '看白色脸颊上的黑斑。它与喉部的黑色区域分开，是辨认树麻雀的好线索。',
      'Look for a black spot on the white cheek. It sits apart from the dark patch on the throat.',
    ],
  },
}
const axes = ['HP', 'PWR', 'DEF', 'MOB', 'INT', 'STL']
const average = (values) => Math.round(values.reduce((a, b) => a + b, 0) / 6)
function displayData(d, lang, tier, nickname, date, tags) {
  const c = catalogs[d.scientificName]
  return {
    name: lang ? d.subjectEn : d.subject,
    latin: d.scientificName,
    traits: tags.map((pair) => pair[lang]),
    stats: c.stats,
    ovr: average(c.stats),
    fact: c.fact[lang],
    tier,
    nickname,
    date,
    lang,
  }
}
function bars(ctx, stats, x, y, w, step) {
  ctx.save()
  ctx.textBaseline = 'middle'
  stats.forEach((v, i) => {
    const top = y + step * i
    ctx.fillStyle = '#c4cedb'
    ctx.textAlign = 'left'
    ctx.font = '40px VT'
    ctx.fillText(axes[i], x, top + 24)
    ctx.textAlign = 'right'
    ctx.fillStyle = '#ffffff'
    ctx.font = '48px VT'
    ctx.fillText(v, x + w, top + 24)
    ctx.fillStyle = '#0b1321'
    ctx.fillRect(x - 3, top + 53, w + 6, 26)
    ctx.fillStyle = '#42536a'
    ctx.fillRect(x, top + 56, w, 20)
    const fill = Math.round((w * v) / 100)
    ctx.fillStyle = '#438eef'
    ctx.fillRect(x, top + 56, fill, 20)
    ctx.fillStyle = '#86caff'
    ctx.fillRect(x, top + 56, fill, 6)
  })
  ctx.restore()
}
function shareCard(
  { name, latin, traits, stats, ovr, fact, tier, nickname, date, lang },
  art,
  brand,
  qr,
) {
  const canvas = document.createElement('canvas')
  canvas.width = 1200
  canvas.height = 1600
  const ctx = canvas.getContext('2d')
  const color = tiers[tier][2],
    ink = '#06090e',
    gold = '#ffc439',
    muted = '#c4cedb'
  const rect = (x, y, w, h, c) => {
    ctx.fillStyle = c
    ctx.fillRect(x, y, w, h)
  }
  const text = (v, x, y, font, c = '#fff', align = 'left') => {
    ctx.font = font
    ctx.fillStyle = c
    ctx.textAlign = align
    ctx.textBaseline = 'middle'
    ctx.fillText(v, x, y)
  }
  const title = (size) => (lang ? size + 'px Press' : 'bold ' + size + 'px Field, Unifont')
  const body = (size) => (lang ? size + 'px VT' : size + 'px Field, Unifont')
  function fit(v, x, y, font, max, size, floor, c, align) {
    for (let n = size; n >= floor; n -= 2) {
      ctx.font = font(n)
      if (ctx.measureText(v).width <= max) {
        text(v, x, y, font(n), c, align)
        return
      }
    }
    throw Error('Text too wide')
  }
  function lines(v, x, y, w, h, font, size, floor, c, center = false) {
    for (let n = size; n >= floor; n -= 2) {
      ctx.font = font(n)
      const rows = []
      let line = ''
      for (const token of lang ? v.split(' ') : [...v]) {
        const next = line + (lang && line ? ' ' : '') + token
        if (line && ctx.measureText(next).width > w) {
          rows.push(line)
          line = token
        } else line = next
      }
      rows.push(line)
      const step = Math.ceil(n * 1.26)
      if (rows.length * step > h || rows.some((s) => ctx.measureText(s).width > w)) continue
      rows.forEach((s, i) =>
        text(s, x, y + step * (i + 0.5) + (center ? (h - step * rows.length) / 2 : 0), font(n), c),
      )
      return
    }
    throw Error('Text overflows')
  }
  function pixel(rows, x, y, unit, c) {
    rows.forEach((row, j) =>
      [...row].forEach((p, i) => {
        if (p === '#') rect(x + i * unit, y + j * unit, unit, unit, c)
      }),
    )
  }
  const star = ['...#...', '...#...', '..###..', '#######', '..###..', '...#...', '...#...']
  rect(0, 0, 1200, 1600, ink)
  rect(12, 12, 1176, 1576, color)
  rect(30, 30, 1140, 1540, '#111827')
  for (const dx of [0, 1])
    for (const dy of [0, 1]) {
      ctx.save()
      ctx.translate(dx * 1200, dy * 1600)
      ctx.scale(dx ? -1 : 1, dy ? -1 : 1)
      rect(30, 30, 68, 14, color)
      rect(30, 44, 40, 16, color)
      rect(30, 60, 16, 38, color)
      rect(70, 70, 15, 15, color)
      ctx.restore()
    }
  for (let i = 0; i <= tier; i++) pixel(star, 572 + 90 * (i - tier / 2), 46, 8, color)
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(brand, 88, 94, 369, 78)
  rect(832, 96, 280, 68, color)
  fit(tiers[tier][lang], 972, 132, title, 258, lang ? 28 : 40, 20, ink, 'center')
  fit(name, 88, 240, title, 840, lang ? 52 : 72, 30, '#fff')
  text(latin, 90, 310, 'italic 52px VT', muted)
  text('OVR', 1043, 212, '26px Press', '#86baff', 'center')
  text(ovr, 1043, 290, '56px Press', '#fff', 'center')
  rect(80, 360, 1040, 816, '#263448')
  rect(84, 364, 1032, 808, '#1f2937')
  // The same display fields feed the detail, preview and independent 3:4 canvas.
  const y = 472
  rect(100, y, 684, 684, ink)
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(art, 108, y + 8, 668, 668)
  bars(ctx, stats, 820, y + 4, 268, 116)
  traits.forEach((value, i) => {
    const x = 114 + i * 492
    pixel(star, x, 400, 6, gold)
    fit(value, x + 60, 423, body, traits.length === 1 ? 912 : 420, lang ? 48 : 42, 28, gold)
  })
  rect(108, 454, 980, 3, '#42536a')
  pixel(
    [
      '..###..',
      '.#####.',
      '##..###',
      '##.####',
      '#######',
      '.#####.',
      '..###..',
      '.......',
      '..###..',
      '...#...',
    ],
    94,
    1214,
    7,
    gold,
  )
  lines(fact, 174, 1190, 920, 150, body, lang ? 48 : 40, 30, '#f3f6ff', true)
  rect(84, 1352, 1032, 4, '#455570')
  text(lang ? 'FOUND BY' : '发现者', 92, 1406, lang ? '34px VT' : '32px Field, Unifont', '#86baff')
  fit(nickname, 238, 1406, body, 380, 48, 26, '#fff')
  text(date, 859, 1406, '42px VT', muted, 'right')
  text(new URL(qr.url).hostname, 92, 1490, '50px VT', '#49e797')
  text('DEMO QR', 862, 1490, '32px VT', muted, 'right')
  const step = Math.floor(174 / qr.matrix.length),
    dim = step * qr.matrix.length
  rect(927, 1370, dim, dim, 'white')
  qr.matrix.forEach((row, y) =>
    [...row].forEach((bit, x) => {
      if (bit === '1') rect(927 + step * x, 1370 + step * y, step, step, ink)
    }),
  )
  return canvas
}
