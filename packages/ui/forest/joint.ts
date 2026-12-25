import { frames } from './forest-frames.data'
import { ease } from './forest-timing'

// Sample a connected silhouette through a joint. Each pixel has one source,
// even at the shoulder where the moving and stationary bones share the coat.
export function joint(
  ctx: CanvasRenderingContext2D,
  atlas: HTMLImageElement,
  left: number,
  top: number,
  width: number,
  height: number,
  weight: (x: number, y: number) => number,
  prepare?: (brush: CanvasRenderingContext2D, key: keyof typeof frames) => void,
) {
  const surface = document.createElement('canvas')
  surface.width = width
  surface.height = height
  const brush = surface.getContext('2d', { willReadFrequently: true })!
  const output = brush.createImageData(width, height)
  const pixels = new Uint32Array(output.data.buffer)
  const weights = new Float32Array(pixels.length)
  const textures = new Map<keyof typeof frames, Uint32Array>()
  for (let i = 0; i < weights.length; i++)
    weights[i] = ease(weight(left + (i % width), top + Math.floor(i / width)))

  function texture(key: keyof typeof frames) {
    const cached = textures.get(key)
    if (cached) return cached
    const [u, v, w, h, x, y] = frames[key]
    brush.clearRect(0, 0, width, height)
    brush.drawImage(atlas, u, v, w, h, x - left, y - top, w, h)
    brush.save()
    brush.translate(-left, -top)
    prepare?.(brush, key)
    brush.restore()
    const source = new Uint32Array(brush.getImageData(0, 0, width, height).data.buffer)
    textures.set(key, source)
    return source
  }

  let previous: { key: keyof typeof frames; angle: number; dx: number; dy: number } | undefined
  return (key: keyof typeof frames, px: number, py: number, angle: number, dx = 0, dy = 0) => {
    if (!angle && !dx && !dy && !prepare) {
      const [u, v, w, h, x, y] = frames[key]
      ctx.drawImage(atlas, u, v, w, h, x, y, w, h)
      return
    }
    if (previous?.key === key && previous.angle === angle && previous.dx === dx && previous.dy === dy) {
      ctx.drawImage(surface, left, top)
      return
    }
    previous = { key, angle, dx, dy }
    const source = texture(key)
    const sin = Math.sin(angle)
    const cos = Math.cos(angle) - 1
    for (let y = 0, i = 0; y < height; y++) {
      const ry = y + top - py - dy
      for (let x = 0; x < width; x++, i++) {
        const w = weights[i]!
        if (!w) {
          pixels[i] = source[i]!
          continue
        }
        const rx = x + left - px - dx
        const u = Math.round(x + w * (cos * rx + sin * ry - dx))
        const v = Math.round(y + w * (cos * ry - sin * rx - dy))
        pixels[i] = u >= 0 && u < width && v >= 0 && v < height ? source[v * width + u]! : 0
      }
    }
    brush.putImageData(output, 0, 0)
    ctx.drawImage(surface, left, top)
  }
}
