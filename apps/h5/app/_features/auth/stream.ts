import { drinkingRipple, fishVisits } from './forest-timing'

// Water boundaries follow the banks in forest-encounter.webp, including the second step.
const surface =
  'M407 702L446 684L526 686L531 698L686 715L621 737L604 816L580 839L646 852L719 857L704 889L650 892L609 928L677 936L583 963L543 998L529 1024L648 1033L681 1050L898 1070L880 1121L990 1154L888 1210L743 1272L625 1301L445 1268L380 1208L545 1160L589 1114L562 1051L410 1038L433 1018L505 1020L493 989L323 965L330 906L489 890L480 839L414 790Z'

export function stream(ctx: CanvasRenderingContext2D, base: HTMLImageElement) {
  const fish = fishVisits()
  const scales = new Path2D('M-19 -4h7v-5h11v-4h9v4h9v4h6v10h-6v4H-9V5h-10l-9 7v-24z')
  const water = new Path2D(surface)
  const ripples: { x: number; y: number; start: number }[] = []
  const foam = Array.from({ length: 27 }, () => ({
    x: 493 + Math.random() * 100,
    height: 7 + Math.random() * 24,
    period: 0.44 + Math.random() * 0.8,
    phase: Math.random(),
    dx: Math.random() * 36 - 18,
  }))
  function touch(x: number, y: number, time: number) {
    if (!ctx.isPointInPath(water, x, y)) return
    fish.tap(x, y, time)
    if (ripples.length >= 6) ripples.shift()
    ripples.push({ x, y, start: time })
  }

  function ring(x: number, y: number, age: number) {
    if (age < 0 || age >= 1) return
    ctx.globalAlpha = 0.95 * (1 - age)
    ctx.beginPath()
    ctx.ellipse(x, y, 6 + age * 99, 2 + age * 21, 0, 0, Math.PI * 2)
    ctx.stroke()
  }
  function jump(time: number) {
    const visit = fish.at(time)
    if (!visit) return
    const { x, y, progress, age } = visit
    ctx.save()
    ctx.clip(water)
    ctx.strokeStyle = '#fff3c6'
    ctx.lineWidth = 4
    ring(x - 52, y, age / 0.7)
    ring(x + 52, y, (age - 0.72) / 0.83)
    ctx.restore()
    ctx.save()
    const landing = age >= 0.72
    const splash = landing ? age - 0.72 : age
    if (splash < 0.42) {
      ctx.fillStyle = '#ceefff'
      ctx.globalAlpha = 1 - splash / 0.42
      for (const speed of [-91, -54, 21, 63, 98]) {
        const height = 310 - Math.abs(speed)
        ctx.fillRect(
          Math.round(x + (landing ? 52 : -52) + speed * splash),
          Math.round(y - height * splash + 670 * splash ** 2),
          5,
          6,
        )
      }
    }
    if (!landing) {
      ctx.globalAlpha = 1
      ctx.beginPath()
      ctx.rect(x - 100, y - 120, 200, 120)
      ctx.clip()
      ctx.translate(Math.round(x + 104 * progress - 52), Math.round(y - 276 * progress * (1 - progress)))
      ctx.rotate(Math.atan2(276 * (2 * progress - 1), 104))
      ctx.fillStyle = '#452f32'
      ctx.strokeStyle = '#452f32'
      ctx.lineWidth = 5
      ctx.stroke(scales)
      ctx.fillStyle = '#ef8736'
      ctx.fill(scales)
      ctx.fillStyle = '#ffdd83'
      ctx.fillRect(-9, 1, 25, 7)
      ctx.fillRect(-9, -8, 9, 4)
      ctx.fillStyle = '#302333'
      ctx.fillRect(10, -5, 5, 5)
    }
    ctx.restore()
  }

  function draw(time: number, deerElapsed: number, light: number) {
    ctx.save()
    ctx.clip(water)
    // Short staggered bands displace only the reflections, leaving the rocks still.
    ctx.globalAlpha = 0.63
    for (let i = 0; i < 68; i++) {
      const y = 704 + i * 8
      if (y > 730 && y < 850) continue
      const shift = Math.round(8 * Math.sin(y * 3 + time * 3) + 5 * Math.sin(y - time * 4))
      ctx.drawImage(base, 300, y, 700, 4, 300 + shift, y, 700, 4)
    }
    ctx.fillStyle = '#fff3c6'
    for (let i = 0; i < 24; i++) {
      const phase = (time * (0.42 + (i % 5) * 0.07) + i * 0.37) % 1
      const x = 442 + ((i * 61) % 210)
      const y = [699, 710, 852, 881, 922, 1031, 1090, 1143][i % 8]!
      ctx.globalAlpha = Math.sin(phase * Math.PI) * (0.68 + 0.26 * light)
      ctx.fillRect(x + 12 * phase, y + 16 * phase, (12 + (i % 4) * 8) * Math.sin(phase * Math.PI), 3)
    }
    ctx.strokeStyle = '#fff9d9'
    ctx.lineWidth = 3
    ring(477, 700, drinkingRipple(deerElapsed))
    ctx.lineWidth = 5
    while (ripples.length && time - ripples[0]!.start > 1.6) ripples.shift()
    for (const { x, y, start } of ripples) {
      ring(x, y, (time - start) / 1.28)
      ring(x, y, (time - start - 0.23) / 1.28)
    }
    ctx.restore()

    ctx.save()
    ctx.fillStyle = '#e6f6ff'
    for (let i = 0; i < 45; i++) {
      const x = 404 + ((i * 47) % 216)
      const p = (time * (1.1 + (i % 6) * 0.18) + i * 0.31) % 1
      const height = x < 486 ? 44 : 91
      ctx.globalAlpha = (x < 540 ? 0.36 : 0.74) * Math.sin(p * Math.PI)
      ctx.fillRect(x, 732 + Math.round(p * p * height), 2 + (i % 4), 4 + Math.round(p * 16))
      if (i % 4 === 0) ctx.fillRect(500 + i, 987 + Math.round(p * p * 29), 3, 7)
    }
    for (const drop of foam) {
      const p = (time / drop.period + drop.phase) % 1
      ctx.globalAlpha = (1 - p) * 0.94
      ctx.fillRect(
        Math.round(drop.x + drop.dx * p),
        Math.round(842 - 4 * p * (1 - p) * drop.height),
        4,
        5,
      )
    }
    ctx.restore()
    jump(time)
  }
  return { draw, touch }
}
