import { frames } from './forest-frames.data'
import { deerPose, dropTime } from './forest-timing'

// Each pose includes the shoulders, chest and neck painted together. Register
// the forehoof on the same spot on the bank across the different atlas crops.
const poses = [
  ['raise0', 0],
  ['raise1', 3],
  ['raise2', 0],
  ['raise3', 3],
  ['alertDeer', 0],
] as const

export function deerMotion(ctx: CanvasRenderingContext2D, atlas: HTMLImageElement) {
  return (t: number, reply: number) => {
    const [name, offset] = poses[deerPose(t)]!
    const [u, v, w, h, left, top] = frames[name]
    const draw = () => ctx.drawImage(atlas, u, v, w, h, left + offset, top, w, h)
    const twitch = Math.max(0, 1 - Math.abs(t - 1.45) * 4)
    if (name === 'alertDeer' && (twitch || reply)) {
      // Only move the ear tips above the brow.
      for (const side of [-1, 0, 1]) {
        ctx.save()
        ctx.beginPath()
        if (side) ctx.rect(side < 0 ? 330 : 432, 240, 102, 63)
        else ctx.rect(left, 303, w, h)
        ctx.clip()
        const root = 432 + side * 32
        ctx.translate(root, 303)
        ctx.rotate(side * (0.13 * twitch + 0.22 * reply))
        ctx.translate(-root, -303)
        draw()
        ctx.restore()
      }
    } else draw()
    if (t < dropTime) {
      ctx.fillStyle = '#ffefc2'
      ctx.fillRect(475, 668 + Math.round(32 * (t / dropTime) ** 2), 5, 7)
    }
  }
}
