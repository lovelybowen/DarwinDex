// Measured in scene seconds. Close quickly, hold through at least one
// 30 Hz frame, then let the upper lid lift more slowly.
export function closure(age: number, duration: number) {
  const phase = age / duration
  if (phase < 0 || phase >= 1) return 0
  const t = Math.min(1, phase / 0.28, (1 - phase) / 0.46)
  return t * t * (3 - 2 * t)
}

export function idleBlink(first: number, interval: number, duration: number) {
  let next = first
  return (time: number, resting: boolean) => {
    // A full-body action has its own painted eyelids. Never carry an
    // unfinished blink over to a differently oriented face.
    if (!resting) next = Math.max(next, time + 1.1)
    if (time >= next + duration) next = time + interval * (0.75 + Math.random() * 0.5)
    return closure(time - next, duration)
  }
}

const coats = {
  rabbit: ['#f2cb9d', '#dfaa7c', '#f7d3ac', '#4e271d'],
  squirrel: ['#e19a46', '#b86529', '#ebaa64', '#341b14'],
  fawn: ['#efb471', '#b76534', '#eaa66c', '#391b12'],
} as const

// Local axes follow the eye corners. The lower lid travels only a short
// distance and meets the upper lid just below the pupil.
export function eyelids(
  ctx: CanvasRenderingContext2D,
  coat: keyof typeof coats,
  amount: number,
  x: number,
  y: number,
  radius: number,
  angle: number,
) {
  if (!amount) return
  const [brow, shadow, cheek, lash] = coats[coat]
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(angle)
  ctx.scale(radius / 12, radius / 12)
  ctx.beginPath()
  ctx.ellipse(0, 0, 12.5, 10.5, 0, 0, Math.PI * 2)
  ctx.clip()
  const fur = ctx.createLinearGradient(0, -10, 0, 10)
  fur.addColorStop(0, brow)
  fur.addColorStop(0.62, shadow)
  fur.addColorStop(1, cheek)
  ctx.fillStyle = fur
  const upper = -25 + 31 * amount
  ctx.beginPath()
  ctx.moveTo(-13, -11)
  ctx.lineTo(13, -11)
  ctx.lineTo(13, -1)
  ctx.quadraticCurveTo(0, upper, -13, -1)
  ctx.fill()
  ctx.beginPath()
  ctx.moveTo(-13, 11)
  ctx.lineTo(13, 11)
  ctx.lineTo(13, -1)
  ctx.quadraticCurveTo(0, 25 - 20 * amount, -13, -1)
  ctx.fill()
  ctx.beginPath()
  ctx.moveTo(-13, -1)
  ctx.quadraticCurveTo(0, upper, 13, -1)
  ctx.quadraticCurveTo(0, upper + 6, -13, -1)
  ctx.fillStyle = lash
  ctx.fill()
  ctx.restore()
}
