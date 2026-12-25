import { frames } from './forest-frames.data'
import { deerHead, dropTime, ease } from './forest-timing'
import { joint } from './joint'

export function deerMotion(ctx: CanvasRenderingContext2D, atlas: HTMLImageElement) {
  const [u, v, w, h, x, y] = frames.deer
  // Register the paintings once, before the skeleton moves. The originals
  // have different leg lengths, so use the drinking stance below the shoulder.
  const stance = new Path2D('M218 380H314Q377 411 390 465L397 543V550H218Z')
  const legs = new Path2D('M218 550H398V619H412V700H218Z')
  const neck = joint(
    ctx,
    atlas,
    204,
    222,
    368,
    498,
    (x, y) => Math.max((x - 405) / 32, (399 - y) / 45, Math.min((x - 355) / 65, (539 - y) / 62)),
    (brush, key) => {
      if (key === 'deer') {
        brush.clip(legs)
        brush.clearRect(200, 550, 220, 160)
        return
      }
      brush.clearRect(200, 200, 116, 520)
      brush.clearRect(200, 507, 195, 213)
      brush.clearRect(200, 568, 210, 152)
      brush.clearRect(200, 620, 229, 100)
      const fade = brush.createLinearGradient(316, 0, 371, 0)
      fade.addColorStop(0, 'transparent')
      fade.addColorStop(1, 'white')
      brush.globalCompositeOperation = 'destination-in'
      brush.fillStyle = fade
      brush.fillRect(200, 200, 400, 540)
      brush.globalCompositeOperation = 'destination-over'
      brush.clip(stance)
      brush.drawImage(atlas, u, v, w, h, x, y, w, h)
    },
  )
  return (t: number, reply: number) => {
    const { pose, px, py, x: cx, y: cy, lift, turn } = deerHead(t)
    if (!lift && !reply) {
      ctx.drawImage(atlas, u, v, w, h, x, y, w, h)
      return
    }
    const listen =
      Math.sin(Math.PI * ease((t - 1.1) / 0.46)) - 0.55 * Math.sin(Math.PI * ease((t - 1.63) / 0.72))
    ctx.save()
    // The hoof pixels never enter the moving texture, even on reversal.
    ctx.clip(legs)
    ctx.drawImage(atlas, u, v, w, h, x, y, w, h)
    ctx.restore()
    neck(
      pose,
      px,
      py,
      turn * 0.68 + 0.065 * reply + 0.076 * listen,
      cx - px,
      cy - py - 3 * listen - 4 * reply,
    )
    if (t > 0.16 && t < dropTime && lift > 0) {
      ctx.fillStyle = '#ffefc2'
      ctx.fillRect(477, 679 + Math.round(21 * ((t - 0.16) / (dropTime - 0.16)) ** 2), 4, 5)
    }
  }
}
