// All times are scene seconds. The scene clock stops along with the canvas.
export const deerDuration = 3.4
export const dropTime = 0.3

export function drinkingRipple(elapsed: number) {
  if (elapsed < deerDuration) return (elapsed - dropTime) / 1.1
  return ((elapsed - deerDuration) % 2.3) / 1.65
}

export function birdOffset(blue: boolean, returning: boolean, elapsed: number) {
  const jump = Math.min(1, Math.max(0, (elapsed - 0.08) / 0.4))
  const perch = returning ? 1 - jump : jump
  return {
    x: Math.round(perch * (blue ? -110 : 90)),
    y: Math.round(perch * (blue ? -11 : 26) - (blue ? 55 : 60) * 4 * jump * (1 - jump)),
  }
}

export function fishVisits(ambientRandom?: () => number) {
  let next = ambientRandom ? 5 + ambientRandom() * 4 : Infinity
  let direction = 1
  let last = -Infinity
  let taps = 0
  let launch = -Infinity
  let x = 0
  let y = 0
  function start(time: number) {
    launch = time
    taps = 0
    if (ambientRandom) next = time + 14 + ambientRandom() * 14
  }
  function tap(px: number, py: number, time: number, panorama = false) {
    if (time - launch < 2) return
    taps = time - last > 0.65 ? 1 : taps + 1
    last = time
    if (taps < 3) return
    start(time)
    direction = 1
    if (panorama) {
      y = Math.max(794, Math.min(py, 920))
      x = Math.max(1080, Math.min(1330, px))
      return
    }
    // Keep takeoff and landing inside the two pools, even for taps on the falls.
    y = py < 1020 ? 902 : 1180
    x = y === 902 ? Math.max(445, Math.min(542, px)) : Math.max(570, Math.min(735, px))
  }
  function at(time: number, panorama = false) {
    // Give an in-progress triple tap priority over a spontaneous jump.
    if (ambientRandom && time >= next && time - last > 0.65) {
      start(time)
      direction = ambientRandom() < 0.5 ? -1 : 1
      if (panorama) {
        x = 1210 + ambientRandom() * 90
        y = 798 + ambientRandom() * 26
      } else {
        y = ambientRandom() < 0.5 ? 902 : 1180
        x = y === 902 ? 450 + ambientRandom() * 80 : 555 + ambientRandom() * 45
      }
    }
    const age = time - launch
    if (age > 1.55) return
    const progress = Math.min(1, age / 0.72)
    return { x, y, age, progress, direction }
  }
  return { tap, at }
}

export function ease(t: number) {
  const p = Math.max(0, Math.min(1, t))
  return p * p * (3 - 2 * p)
}

const riseDelay = 0.03
const rise = 0.78
const lower = 0.96

// Reverse from the current height on a second tap. Never snap back to the water.
export function respondToDeer(elapsed: number) {
  if (elapsed <= deerDuration - lower) return Math.min(1.45, elapsed)
  return riseDelay + rise * Math.max(0, (deerDuration - elapsed) / lower)
}

const heads = [
  ['deer', 460, 626],
  ['raise0', 458, 595],
  ['raise1', 475, 551],
  ['raise2', 485, 457],
  ['raise3', 451, 406],
  ['alertDeer', 434, 337],
] as const
export function deerHead(elapsed: number) {
  const lift = ease(Math.min((elapsed - riseDelay) / rise, (deerDuration - elapsed) / lower))
  const y = 626 - 289 * lift
  const x = 460 - 26 * lift + 33 * Math.sin(Math.PI * lift)
  const [pose, px, py] = heads.reduce((best, frame) =>
    Math.abs(frame[2] - y) < Math.abs(best[2] - y) ? frame : best,
  )
  // Rotate the shoulder toward the interpolated point. Small corrections keep
  // the jaw continuous across different hand-painted views of the face.
  const turn = Math.atan2(y - 470, x - 376) - Math.atan2(py - 470, px - 376)
  return { lift, pose, x, y, px, py, turn }
}

export function branchDip(elapsed: number) {
  const age = elapsed - 0.48
  if (age <= 0 || age >= 0.48) return 0
  return Math.round(13 * Math.sin(age * 15) * (1 - age / 0.48) ** 2)
}
