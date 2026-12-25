import { yellowFrames, type Pose } from './yellow-frames'

type Sequence = readonly (readonly [number, Pose])[]
const hop: Sequence = [
  [0, 'crouch'],
  [0.08, 'push'],
  [0.115, 'lift'],
  [0.165, 'fan'],
  [0.2, 'beat'],
  [0.25, 'push'],
  [0.28, 'lift'],
  [0.335, 'fan'],
  [0.37, 'beat'],
  [0.415, 'brake'],
  [0.48, 'crouch'],
  [0.61, 'rest'],
  [0.69, 'sing'],
  [0.78, 'trill'],
  [0.86, 'sing'],
  [0.93, 'rest'],
  [1, 'sing'],
  [1.09, 'rest'],
]
const idle: Sequence = [
  [0, 'rest'],
  [0.87, 'look'],
  [1.52, 'rest'],
  [1.8, 'blink'],
  [1.9, 'rest'],
  [2.54, 'look'],
  [2.68, 'rest'],
  [3, 'down'],
  [3.42, 'peck'],
  [3.52, 'down'],
  [3.91, 'rest'],
  [4.6, 'front'],
  [5.2, 'rest'],
  [5.54, 'turn'],
  [6.02, 'preen'],
  [6.19, 'turn'],
  [6.37, 'preen'],
  [6.56, 'turn'],
  [7.03, 'rest'],
  [7.54, 'blink'],
  [7.63, 'rest'],
  [8.18, 'sing'],
  [8.85, 'rest'],
  [9.34, 'look'],
  [9.51, 'rest'],
]
const answer: Sequence = [
  [0, 'sing'],
  [0.14, 'trill'],
  [0.23, 'sing'],
  [0.32, 'rest'],
  [0.45, 'sing'],
  [0.55, 'rest'],
]
function frame(sequence: Sequence, time: number) {
  let pose: Pose = 'rest'
  for (const [start, key] of sequence) {
    if (time < start) break
    pose = key
  }
  return pose
}

export function yellowBird(ctx: CanvasRenderingContext2D, sheet: HTMLImageElement) {
  const paint = yellowFrames(sheet)
  let watch: Pose | undefined
  let lastAction = 0
  let nextLook = 0
  function gaze(x?: number, y?: number) {
    if (x === undefined || y === undefined) {
      watch = undefined
      return
    }
    watch = y < -24 ? 'sing' : y > 22 ? 'down' : x > 12 ? 'front' : 'look'
  }
  function draw(
    x: number,
    y: number,
    time: number,
    elapsed: number | undefined,
    blueAge: number,
    returning: boolean,
  ) {
    let pose: Pose
    if (elapsed !== undefined) {
      pose = frame(hop, elapsed)
      lastAction = time
      nextLook = time + 0.24
    } else if (blueAge >= 0.62 && blueAge < 1.38) {
      pose = frame(answer, blueAge - 0.62)
      lastAction = time
    } else if (watch && time >= nextLook) {
      pose = watch
      lastAction = time
    } else pose = frame(idle, (time - lastAction) % 10.2)
    const outward = elapsed !== undefined && !returning
    if (outward && (elapsed < 0.04 || (elapsed >= 0.61 && elapsed < 0.69))) pose = 'front'
    paint(ctx, pose, x, y, outward && elapsed < 0.61)
  }
  return { draw, gaze }
}
