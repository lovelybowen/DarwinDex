// Small pixel details in the painting's 1024 × 1536 coordinate system.
export function grass(ctx: CanvasRenderingContext2D, x: number, y: number, bend: number) {
  ctx.save()
  ctx.translate(x, y)
  for (let i = -3; i <= 3; i++) {
    const length = 5 + (((i + 4) * 3) % 5)
    for (let j = 0; j < length; j++) {
      const progress = j / length
      ctx.fillStyle = progress > 0.72 ? '#b5ba4c' : progress > 0.38 ? '#778833' : '#3c5727'
      ctx.fillRect(
        Math.round(i * (3 + progress * 4) + bend * progress ** 2),
        -3 * j,
        j === length - 1 ? 3 : 5,
        4,
      )
    }
  }
  ctx.restore()
}

export function twig(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  dip: number,
  direction: number,
) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(direction, 1)
  // The tip follows the bird's weight. Keep the end by the trunk fixed.
  for (let i = -12; i <= 8; i++) {
    const dy = Math.round(dip * Math.min(1, (i + 12) / 12) - i * 0.65)
    ctx.fillStyle = '#392318'
    ctx.fillRect(i * 4, dy, 5, 7)
    ctx.fillStyle = i % 4 ? '#774a28' : '#bc863e'
    ctx.fillRect(i * 4, dy, 4, 3)
  }
  ctx.translate(22, dip - 4)
  ctx.rotate(dip * 0.055)
  ctx.fillStyle = '#75852a'
  ctx.fillRect(0, -9, 6, 12)
  ctx.fillRect(4, -13, 8, 8)
  ctx.fillStyle = '#ccbd49'
  ctx.fillRect(8, -14, 6, 4)
  ctx.restore()
}

export function blossom(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  load: number,
  side: number,
) {
  ctx.save()
  ctx.translate(x, y + 20)
  ctx.scale(side, 1)
  ctx.rotate(-0.27 * load)
  ctx.fillStyle = '#6c8136'
  ctx.fillRect(-2, -21, 4, 22)
  ctx.fillRect(-10, -12, 10, 5)
  ctx.translate(0, -20 + Math.round(5 * load))
  for (const [dx, dy] of [
    [0, -8],
    [8, -3],
    [5, 6],
    [-5, 6],
    [-8, -3],
  ] as const) {
    ctx.fillStyle = '#d59a76'
    ctx.fillRect(dx - 4, dy - 2, 8, 8)
    ctx.fillStyle = '#fff0c8'
    ctx.fillRect(dx - 4, dy - 4, 8, 7)
  }
  ctx.fillStyle = '#ffb832'
  ctx.fillRect(-4, -3, 8, 7)
  ctx.restore()
}

// Half of a raccoon's face, reflected around its nose. The last few rows
// disappear behind the fern instead of fading in over the leaves.
const mask = [
  '.......gggg..',
  '......gwwwwg.',
  '......gwddwg.',
  '..gggggbddbg.',
  'ggbbbbbgbbg..',
  'bbbbbbbbbgg..',
  'bbwwwwwwbbgg.',
  'bwwddddddbbgg',
  'wwdddeeddddgg',
  'wwdddeeddddgg',
  'wwwwddddddwwg',
  'ddwwwwwwwwgg.',
  'ddwwwwwwgg...',
  'wwwwgggg.....',
  'gggg.........',
]
const fur: Record<string, string> = {
  g: '#493e37',
  w: '#ffe5bd',
  b: '#ac9377',
  d: '#221e25',
  e: '#0c1017',
}

export function visitor(ctx: CanvasRenderingContext2D) {
  let next = 18 + Math.random() * 8
  let startled = -Infinity
  let visible = false
  function touch(x: number, y: number, time: number) {
    if (!visible || Math.hypot(x - 110, y - 806) > 55) return false
    startled = time
    return true
  }
  function draw(time: number, drift: number) {
    const t = time - next
    visible = t >= 0.4 && t < 3.9
    if (t < 0) return
    if (t >= 4.4) {
      next = time + 35 + Math.random() * 35
      return
    }
    const rise = Math.min(1, t / 0.7, (4.4 - t) / 0.65)
    const duck = Math.max(0, 1 - Math.abs(time - startled - 0.25) / 0.25)
    ctx.save()
    ctx.beginPath()
    ctx.rect(48, 755, 128, 79)
    ctx.clip()
    ctx.translate(
      Math.round(110 + 5 * drift + 6 * Math.sin(t * 2)),
      Math.round(835 - 61 * rise + 21 * duck),
    )
    ctx.rotate(0.1 * Math.sin(t * 2))
    for (const side of [-1, 1]) {
      ctx.save()
      ctx.scale(side, 1)
      mask.forEach((row, j) => {
        for (let i = 0; i < row.length; i++) {
          const color = fur[row[i]!]
          if (!color) continue
          ctx.fillStyle = color
          ctx.fillRect(i * 4, j * 4, 4.5, 4.5)
        }
      })
      if (t < 1.8 || t > 1.96) {
        ctx.fillStyle = '#fff5d6'
        ctx.fillRect(21, 32, 4, 4)
      }
      ctx.restore()
    }
    ctx.restore()
  }
  return { touch, draw }
}
