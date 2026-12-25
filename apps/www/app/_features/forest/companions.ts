import { eyelids, idleBlink } from './blink'

// The contact points are measured in the source sheets, independently of
// the cell edges. Pin paws to the moss and claws to the moving branch.
type Anchor = readonly [number, number]
type Cue = readonly [seconds: number, pose: number]
const foxFeet: Anchor[] = [
  [66, 243],
  [416, 243],
  [767, 243],
  [1117, 243],
  [66, 524],
  [417, 524],
  [768, 524],
  [1118, 524],
]
const claws: Anchor[] = [
  [204, 766],
  [552, 766],
  [894, 766],
  [1250, 766],
  [180, 1057],
  [533, 1047],
  [874, 1041],
  [1251, 1059],
]
const rabbitFeet: Anchor[] = [
  [222, 289],
  [536, 289],
  [846, 289],
  [1142, 289],
  [217, 595],
  [526, 597],
  [835, 598],
  [1144, 597],
]
const squirrelFeet: Anchor[] = [
  [116, 900],
  [428, 901],
  [736, 900],
  [1044, 900],
  [118, 1211],
  [423, 1211],
  [735, 1212],
  [1040, 1211],
]
const wake: Cue[] = [
  [0, 1],
  [0.11, 2],
  [0.26, 3],
  [0.41, 4],
  [0.76, 6],
  [0.94, 4],
  [1.15, 5],
  [1.61, 4],
  [1.79, 7],
  [1.91, 4],
  [2.12, 3],
  [2.34, 2],
  [2.55, 1],
  [2.71, 0],
]
const listen: Cue[] = [
  [0, 1],
  [0.09, 2],
  [0.22, 6],
  [0.31, 3],
  [0.45, 4],
  [0.64, 3],
  [0.77, 5],
  [0.87, 3],
  [0.99, 6],
  [1.1, 3],
  [1.25, 6],
  [1.34, 2],
  [1.43, 1],
  [1.54, 0],
]
const nibble: Cue[] = [
  [0, 1],
  [0.16, 2],
  [0.28, 3],
  [0.38, 2],
  [0.5, 4],
  [0.62, 3],
  [0.74, 2],
  [0.85, 1],
  [1, 5],
  [1.14, 6],
  [1.4, 5],
  [1.55, 7],
  [1.72, 0],
]
const flight: Cue[] = [
  [0, 3],
  [0.08, 4],
  [0.13, 5],
  [0.2, 6],
  [0.26, 4],
  [0.31, 5],
  [0.37, 6],
  [0.42, 7],
  [0.48, 3],
  [0.59, 0],
  [0.72, 2],
  [0.84, 0],
  [0.98, 1],
  [1.18, 0],
]
function pose(cues: Cue[], elapsed: number) {
  return cues.findLast(([start]) => elapsed >= start)?.[1] ?? 0
}

export function companions(
  ctx: CanvasRenderingContext2D,
  foxSheet: HTMLImageElement,
  rabbitSheet: HTMLImageElement,
) {
  function paint(
    sheet: HTMLImageElement,
    anchors: Anchor[],
    index: number,
    x: number,
    y: number,
    scale: number,
    flip = false,
  ) {
    const [ax, ay] = anchors[index]!
    const row = Math.floor(index / 4) + (anchors === claws || anchors === squirrelFeet ? 2 : 0)
    const width = sheet.naturalWidth / 4
    const left = Math.round((index % 4) * width) + 2
    const right = Math.round(((index % 4) + 1) * width) - 2
    // The upper wing on the last row crosses the mathematical cell boundary.
    const rows = sheet === foxSheet ? [0, 273, 560, 815, 1122] : [0, 310, 630, 924, 1254]
    const top = rows[row]!,
      w = right - left,
      h = rows[row + 1]! - top
    ctx.save()
    ctx.translate(x, y)
    if (flip) ctx.scale(-1, 1)
    ctx.drawImage(
      sheet,
      left,
      top,
      w,
      h,
      Math.round((left - ax) * scale),
      Math.round((top - ay) * scale),
      w * scale,
      h * scale,
    )
    ctx.restore()
  }
  const shade = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
  shade.addColorStop(0, '#120f08ef')
  shade.addColorStop(0.65, '#181807b9')
  shade.addColorStop(1, '#18180700')
  function shadow(x: number, y: number, w: number, h: number) {
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(w, h)
    ctx.fillStyle = shade
    ctx.fillRect(-1, -1, 2, 2)
    ctx.restore()
  }
  function fox(time: number, t: number | undefined, reply: number) {
    const idle = time % 8.9
    const key =
      t !== undefined
        ? pose(wake, t)
        : reply > 0.74
          ? 2
          : reply > 0.14 || (idle > 4.51 && idle < 4.84)
            ? 1
            : 0
    shadow(721, 648, 158, 25)
    paint(foxSheet, foxFeet, key, 635, 650, 0.84)
  }
  const rabbitBlink = idleBlink(1.08, 5.35, 0.21)
  const squirrelBlink = idleBlink(2.08, 3.85, 0.18)
  function bunny(time: number, t: number | undefined, reply: number) {
    const idle = time % 5.7
    const key =
      t !== undefined
        ? pose(listen, t)
        : reply > 0.75
          ? 2
          : reply > 0.15 || (idle > 1.68 && idle < 1.9)
            ? 1
            : 0
    shadow(151, 751, 84, 12)
    paint(rabbitSheet, rabbitFeet, key, 199, 754, 0.82)
    eyelids(ctx, 'rabbit', rabbitBlink(time, key === 0), 195, 622, 10, 0.11)
  }
  function squirrel(time: number, t: number | undefined, reply: number) {
    const idle = time % 7.7
    const key =
      t !== undefined
        ? pose(nibble, t)
        : reply > 0.75
          ? 5
          : reply > 0.15 || (idle > 3.1 && idle < 3.52)
            ? 1
            : 0
    shadow(912, 770, 75, 12)
    paint(rabbitSheet, squirrelFeet, key, 888, 771, 0.69)
    eyelids(ctx, 'squirrel', squirrelBlink(time, key === 0), 882, 653, 8.5, -0.48)
    if (t === undefined) return
    for (const start of [0.32, 0.57]) {
      const age = t - start
      if (age < 0 || age > 0.37) continue
      ctx.fillStyle = '#ffc568'
      ctx.fillRect(854 - Math.round(33 * age), 699 + Math.round(310 * age * age), 4, 3)
    }
  }
  function blue(
    x: number,
    y: number,
    time: number,
    t: number | undefined,
    reply: number,
    returning: boolean,
  ) {
    const idle = time % 6.9
    const key =
      t !== undefined
        ? pose(flight, t)
        : reply > 0.2 || (idle > 2.15 && idle < 2.39)
          ? 1
          : idle > 5 && idle < 5.18
            ? 2
            : 0
    paint(foxSheet, claws, key, x, y, 0.54, !returning && t !== undefined && t >= 0.08 && t < 0.48)
  }
  return { fox, bunny, squirrel, blue }
}
