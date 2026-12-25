import { blossom, grass, visitor } from './understory'
const woodlandMushrooms = [
  [940, 886, 81],
  [815, 941, 39],
  [128, 1263, 102],
] as const

export function forestWeather(ctx: CanvasRenderingContext2D, base: HTMLImageElement, panorama = false) {
  // The desktop canopy and sun are 515px right and 100px above the portrait ones.
  const mushrooms = panorama
    ? ([
        [174, 895, 77],
        [1033, 798, 68],
      ] as const)
    : woodlandMushrooms
  const raccoon = visitor(ctx)
  const wing = new Path2D('M1-4h4v-5h6v-4h9v9h-3v5h-5v3h3v6h-4v3H5V9H1z')
  const blue = new Path2D('M3-3h4v-4h6v-3h4v6h-4v3H8v3H3zM4 4h7v5H6V7H4z')
  const leaf = new Path2D('M-12 0h4v-4h4v-4H8v-4h4V0H8v4H4v4H-8V4h-4z')
  const lights = Array.from({ length: 38 }, (_, i) => ({
    x: Math.random() * 980 + 22,
    y: 220 + Math.random() * 962,
    phase: Math.random() * 10,
    speed: 0.4 + Math.random() * 0.86,
    size: 2 + (i % 5),
  }))
  const flashes = mushrooms.map(() => -Infinity)
  let flutter = -Infinity
  let butterflyX = 0
  let butterflyY = 0

  function hit(x: number, y: number) {
    return mushrooms.findIndex(([cx, cy, radius]) => Math.hypot(x - cx, y - cy) < Math.max(63, radius))
  }

  function touch(x: number, y: number, time: number) {
    if (!panorama && raccoon.touch(x, y, time)) return true
    if (Math.hypot(x - butterflyX, y - butterflyY) < 49) {
      flutter = time
      return true
    }
    const index = hit(x, y)
    if (index < 0) return false
    flashes[index] = time
    return true
  }

  function glow(x: number, y: number, radius: number, color: string, strength: number) {
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius)
    gradient.addColorStop(0, color)
    gradient.addColorStop(1, color + '00')
    ctx.fillStyle = gradient
    ctx.globalAlpha = strength
    ctx.fillRect(x - radius, y - radius, 2 * radius, 2 * radius)
  }

  function distance(time: number, drift: number) {
    ctx.save()
    ctx.globalCompositeOperation = 'screen'
    // Two layers of mist pass the trunks at different heights and speeds.
    ctx.save()
    ctx.scale(1, 0.29)
    for (let i = 0; i < 8; i++) {
      const x = 303 + i * 72 + 117 * Math.sin(time * (i % 2 ? 0.29 : 0.18) + i * 4) - 8 * drift
      const y = 393 + (i % 3) * 39 + 20 * Math.cos(time * 0.42 + i)
      glow(x, y / 0.29, 155 + (i % 3) * 39, '#fff3e4', 0.19 + 0.07 * Math.sin(time * 0.7 + i))
    }
    ctx.restore()
    ctx.fillStyle = '#ffeab4'
    for (let i = 0; i < 30; i++) {
      const p = (time * (0.043 + (i % 4) * 0.01) + i * 0.73) % 1
      ctx.globalAlpha = 0.75 * Math.sin(p * Math.PI)
      ctx.fillRect(
        250 + ((i * 79) % 560) + 20 * Math.sin(i + 6 * p) - drift * 6,
        490 - p * 308,
        (i % 3) + 1,
        3,
      )
    }
    const light = 0.5 + 0.5 * Math.sin(time * 0.94)
    glow(700 - drift * 4, 306, 212, '#ffb04b', 0.07 + 0.24 * light)
    for (const [x, y, length, width] of [
      [548, 155, 390, 51],
      [496, 177, 359, 19],
      [618, 184, 317, 37],
      [704, 300, 288, 55],
    ] as const) {
      ctx.save()
      ctx.translate(x - drift * 5, y)
      ctx.rotate((x > 650 ? 0.55 : 0.99) + 0.085 * Math.sin(time * 0.45 + x))
      const shaft = ctx.createLinearGradient(0, 0, 0, length)
      shaft.addColorStop(0, '#ffd47400')
      shaft.addColorStop(0.33, '#ffdb89')
      shaft.addColorStop(1, '#ffedb000')
      ctx.fillStyle = shaft
      ctx.globalAlpha = 0.21 + 0.13 * Math.sin(time * 0.8 + x)
      ctx.beginPath()
      ctx.moveTo(-6, 0)
      ctx.lineTo(6, 0)
      ctx.lineTo(width, length)
      ctx.lineTo(-width, length)
      ctx.fill()
      ctx.restore()
    }
    ctx.restore()
    return light
  }

  function spark(x: number, y: number, size: number, alpha: number) {
    if (alpha < 0.04) return
    if (size > 3) glow(x, y, size * 4, '#ffad18', alpha * 0.8)
    ctx.fillStyle = '#fff8af'
    ctx.globalAlpha = alpha
    ctx.fillRect(Math.round(x - size / 2), Math.round(y - size / 2), size, size)
  }

  function butterfly(time: number, drift: number) {
    // Rest on the blossoms at both ends of the crossing.
    const leg = Math.max(0, time - 5.5) % 17
    const progress = Math.max(0, Math.min(1, ((leg % 8.5) - 2) / 6.5))
    const flight = Math.sin(progress * Math.PI)
    const direction = leg < 8.5 ? 1 : -1
    const fraction = (1 - direction * Math.cos(progress * Math.PI)) / 2
    ctx.save()
    const arc = Math.min(1, (time - flutter) / 1.25) * Math.PI
    const load = Math.max(0, 1 - 6 * flight - 4 * Math.sin(arc))
    blossom(ctx, 316, 356, fraction < 0.5 ? load : 0, 1)
    blossom(ctx, 925, 466, fraction > 0.5 ? load : 0, -1)
    butterflyX =
      316 +
      609 * fraction +
      (fraction < 0.5 ? -5 : 5) * load +
      drift * 11 * flight +
      42 * Math.sin(2 * arc)
    butterflyY =
      342 + 110 * fraction + 5 * load - flight * (99 + 42 * Math.sin(time * 2.2)) - 68 * Math.sin(arc)
    ctx.translate(butterflyX, butterflyY)
    ctx.rotate(direction * flight * (0.7 + 0.4 * Math.cos(time * 2.2)))
    ctx.fillStyle = '#142a46'
    ctx.fillRect(-2, -8, 4, 18)
    ctx.scale(0.32 + (0.4 + 0.58 * flight) * Math.abs(Math.cos(time * 9)), 1.16)
    for (let i = 0; i < 2; i++) {
      ctx.scale(-1, 1)
      ctx.fillStyle = '#102840'
      ctx.fill(wing)
      ctx.fillStyle = '#44c9ff'
      ctx.fill(blue)
      ctx.fillStyle = '#f8ffff'
      ctx.fillRect(12, -10, 5, 3)
    }
    ctx.restore()
  }

  function foreground(time: number, drift: number) {
    ctx.save()
    if (!panorama) {
      raccoon.draw(time, drift)
      // Follow the tips of the ferns, keeping their stems fixed to the banks.
      for (const [x, y, w, h] of [
        [12, 824, 312, 92],
        [942, 524, 107, 70],
        [60, 1128, 275, 104],
      ] as const) {
        ctx.save()
        ctx.beginPath()
        ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, 2 * Math.PI)
        ctx.clip()
        const breeze = Math.sin(time * 1.8 + y) * (1 + Math.sin(time * 0.66 + x))
        ctx.translate(x, y + h)
        ctx.rotate(0.014 * breeze + 0.027 * drift)
        ctx.drawImage(base, x - 12, y - 20, w + 24, h + 40, -12, -h - 20, w + 24, h + 40)
        ctx.restore()
      }
      grass(ctx, 99, 846, 4 * Math.sin(time * 1.6) + 9 * drift)
      grass(ctx, 131, 849, 6 * Math.sin(time * 1.6 + 0.4) + 11 * drift)
    }
    ctx.globalCompositeOperation = 'screen'
    mushrooms.forEach(([x, y, r], i) => {
      const pulse = 0.31 + 0.18 * Math.sin(time * 1.65 + i)
      glow(x, y, r * 1.45, '#ff990f', pulse)
      const age = time - flashes[i]!
      if (age >= 2.35) return
      glow(x, y, r * 1.8, '#ffe06f', Math.min(1, age * 7) * Math.max(0, 1 - age / 1.25))
      for (let j = 0; j < 7; j++) {
        const life = (age - j * 0.075) / 1.85
        if (life <= 0 || life >= 1) continue
        const angle = j * 2.4 + life * 3
        spark(
          x + Math.cos(angle) * (12 + life * 58) + drift * 15,
          y - life * (80 + 12 * j) + 7 * Math.sin(angle),
          3 + (j % 4),
          Math.sin(Math.PI * life),
        )
      }
    })
    for (const light of lights) {
      const p = light.phase + time * light.speed
      spark(
        light.x + Math.sin(p) * 31 + drift * light.size * 2,
        light.y + 42 * Math.cos(p * 0.67),
        light.size,
        0.9 * Math.max(0, Math.sin(p * 1.8)),
      )
    }
    ctx.restore()

    for (const [i, period] of [10.8, 14.3].entries()) {
      const t = (time + (i ? 9 : 1)) % period
      if (t > 7.9) continue
      const floating = Math.max(0, t - 6.8)
      const fall = Math.min(t, 6.8)
      const x = (i ? 831 - fall * 30 : 192 + fall * 49) + 62 * Math.sin(fall * 2) + drift * 15
      const y = 131 + fall * 112 + 18 * Math.cos(fall * 4)
      ctx.save()
      ctx.translate(x - floating * 100, y + floating * 36)
      ctx.scale(1, 1 - Math.min(0.62, floating * 4))
      ctx.rotate(fall * 2.4 + floating * 0.5)
      ctx.scale(1, Math.cos(fall * 3.4))
      ctx.globalAlpha = Math.min(1, t, 7.9 - t)
      ctx.fillStyle = i ? '#ef9c34' : '#cfcb47'
      ctx.fill(leaf)
      ctx.fillStyle = '#936029'
      ctx.fillRect(-13, 1, 19, 3)
      ctx.restore()
    }
    butterfly(time, drift)
  }
  return { touch, distance, foreground, hit }
}
