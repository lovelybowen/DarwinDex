import { closure, eyelids, idleBlink } from './blink'

// The nine full-body drawings share a hoof line. Coordinates are in the
// original sheet, followed by the eye position in the portrait painting.
const poses = [
  [12, 38, 456, 641],
  [377, 38, 464, 613],
  [738, 38, 500, 549],
  [14, 505, 496, 447],
  [378, 505, 471, 405],
  [739, 505, 467, 354],
  [16, 973, 468, 357],
  [381, 973, 490, 514],
] as const
type Pose = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7
type Key = readonly [ms: number, left: number, right: number]
const listen: Key[] = [
  [0, 0, 0],
  [175, 0, 0],
  [310, -24, 0],
  [380, -21, 6],
  [467, -10, 20],
  [560, -13, 14],
  [685, -13, 14],
  [810, 4, 9],
  [925, 0, -4],
  [1040, 0, 0],
]
const tilt: Key[] = [
  [0, 0, 0],
  [110, 0, 0],
  [220, -14, 2],
  [320, 4, 9],
  [410, 0, 5],
  [540, 0, 5],
  [690, 0, -5],
  [790, 0, 0],
]
const settle: Key[] = [
  [0, 0, 0],
  [113, 1, 13],
  [236, -7, -2],
  [366, 0, 0],
]
// The scene clock already supplies the drinking pauses on both ends.
const sequence: readonly [number, Pose, Key[]?][] = [
  [0, 0],
  [40, 1],
  [155, 2],
  [255, 3],
  [350, 4],
  [470, 5, listen],
  [1520, 6, tilt],
  [2380, 5, settle],
  [2840, 4],
  [2990, 3],
  [3120, 7],
  [3245, 1],
  // Reuse the first drinking drawing to avoid a one-frame shift at rest.
  [3400, 0],
]
function frame(t: number) {
  return sequence.findLast(([start]) => start <= t * 1000) ?? sequence[0]!
}
function angles(keys: Key[], ms: number) {
  for (let i = 1; i < keys.length; i++) {
    const [end, u, v] = keys[i]!
    if (ms > end) continue
    const [start, x, y] = keys[i - 1]!
    const w = (1 - Math.cos((Math.PI * (ms - start)) / (end - start))) / 2
    return [x + (u - x) * w, y + (v - y) * w] as const
  }
  return [0, 0] as const
}

// Only sample the ear sector. The innermost five pixels are pinned to
// the brow and the influence falls off on either side of the ear.
function swivel(
  src: Uint32Array,
  out: Uint32Array,
  px: number,
  py: number,
  angle: number,
  degrees: number,
  minX = 0,
) {
  if (!degrees) return
  const rad = (degrees * Math.PI) / 180
  for (let y = Math.max(0, py - 84); y < py + 42; y++)
    for (let x = Math.max(minX, px - 84); x < px + 84; x++) {
      const dx = x - px,
        dy = y - py,
        radius = Math.hypot(dx, dy)
      if (radius > 84 || radius <= 5) continue
      const theta = Math.atan2(dy, dx) - angle
      const off = Math.abs(Math.atan2(Math.sin(theta), Math.cos(theta)))
      if (off > 1.29) continue
      const root = Math.min(1, (radius - 5) / 21),
        edge = Math.min(1, (1.29 - off) / 0.56)
      const a = rad * root * root * (3 - 2 * root) * edge
      const u = Math.round(px + dx * Math.cos(a) + dy * Math.sin(a)),
        v = Math.round(py + dy * Math.cos(a) - dx * Math.sin(a))
      out[y * 400 + x] = u < minX ? 0 : (src[v * 400 + u] ?? 0)
    }
}

export function fawn(ctx: CanvasRenderingContext2D, sheet: HTMLImageElement) {
  const tile = document.createElement('canvas')
  tile.width = 400
  tile.height = 466
  const c = tile.getContext('2d', { willReadFrequently: true })!
  const dest = c.createImageData(400, 160)
  const out = new Uint32Array(dest.data.buffer)
  let last: Pose | undefined
  let source: Uint32Array | undefined
  let hovered = false
  const drinkingBlink = idleBlink(0.53, 4.6, 0.26)
  function draw(t: number, reply: number, time: number) {
    const [start, k, keys] = frame(t)
    const [left, top] = poses[k]
    if (last !== k) {
      const x = (k % 3) * 374,
        y = k < 3 ? 0 : k < 6 ? 461 : 914,
        h = k === 6 ? 455 : 453
      c.clearRect(0, 0, 400, 466)
      c.drawImage(sheet, x, y, 374, h, 12 + x - left, y - top + 39, 374, h)
      hovered = false
      source =
        keys || k === 0
          ? new Uint32Array(c.getImageData(0, k === 0 ? 240 : 0, 400, 160).data.buffer)
          : undefined
      last = k
    }
    if (k === 0 && source && (reply || hovered)) {
      // In the drinking cel x=292 separates the neck highlight from the
      // moving ear. Keep both reads and writes on the ear side of the gap.
      out.set(source)
      swivel(source, out, 303, 69, -1.08, reply * 13, 292)
      c.putImageData(dest, 0, 240)
      hovered = !!reply
    }
    if (keys && source) {
      const [l, r] = angles(keys, t * 1000 - start)
      out.set(source)
      if (k === 5) {
        swivel(source, out, 257, 57, -2.27, l - 6 * reply)
        swivel(source, out, 311, 56, -0.99, r + 6 * reply)
      } else {
        swivel(source, out, 252, 72, -2.86, l - 5 * reply)
        swivel(source, out, 288, 48, -1.43, r + 5 * reply)
      }
      c.putImageData(dest, 0, 0)
    }
    ctx.drawImage(tile, 183, 276)
    // Paint on the scene, never on the cached ear animation tile.
    const drinking = drinkingBlink(time, k === 0)
    if (k === 0) eyelids(ctx, 'fawn', drinking, 456, 641, 13, 0.86)
    if (k === 5) {
      const blink = closure(t - 1.02, 0.24)
      eyelids(ctx, 'fawn', blink, 446, 355.5, 11.5, 0.38)
      eyelids(ctx, 'fawn', blink, 490, 354.5, 10.6, -0.47)
    }
    if (t > 0.04 && t < 0.3) {
      ctx.fillStyle = '#ffefc2'
      ctx.fillRect(477, 665 + Math.round(21 * ((t - 0.04) / 0.26) ** 2), 4, 5)
    }
  }
  function head(t: number) {
    const [, , x, y] = poses[frame(t)[1]]
    return { x, y }
  }
  function resume(t: number) {
    if (t < 2.84) return t
    const pose = frame(t)[1]
    return sequence.find(([, key]) => key === (pose === 7 ? 2 : pose))![0] / 1000
  }
  return { draw, head, resume }
}
