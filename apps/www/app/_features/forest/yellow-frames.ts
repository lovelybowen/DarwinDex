// The landing grip is the origin of each pose. Airborne frames use the
// projected grip below the body so the breast follows the same arc.
const poses = {
  rest: [0, 137, 254],
  blink: [1, 445, 254],
  sing: [2, 756, 254],
  trill: [3, 1070, 254],
  front: [4, 138, 561],
  look: [5, 447, 561],
  down: [6, 757, 561],
  peck: [7, 1070, 561],
  turn: [8, 138, 865],
  preen: [9, 446, 865],
  crouch: [10, 757, 865],
  push: [11, 1072, 865],
  lift: [12, 151, 1172],
  fan: [13, 455, 1162],
  beat: [14, 766, 1162],
  brake: [15, 1045, 1158],
} as const
export type Pose = keyof typeof poses
const rows = [0, 310, 605, 905, 1254]
const columns = [0, 306, 627, 942, 1254]
export function yellowFrames(sheet: HTMLImageElement) {
  return (ctx: CanvasRenderingContext2D, pose: Pose, x: number, y: number, right: boolean) => {
    const [index, ax, ay] = poses[pose]
    const col = index % 4,
      row = Math.floor(index / 4)
    const left = columns[col]!,
      top = rows[row]!
    const width = columns[col + 1]! - left,
      height = rows[row + 1]! - top
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(right ? -0.46 : 0.46, 0.46)
    ctx.drawImage(sheet, left, top, width, height, left - ax, top - ay, width, height)
    ctx.restore()
  }
}
