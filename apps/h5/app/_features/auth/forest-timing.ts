// All times are scene seconds. The scene clock stops along with the canvas.
export const deerDuration = 3.4
export const dropTime = 0.3

export function drinkingRipple(elapsed: number) {
  if (elapsed < deerDuration) return (elapsed - dropTime) / 1.1
  return ((elapsed - deerDuration) % 2.3) / 1.65
}

export function birdOffset(blue: boolean, returning: boolean, elapsed: number) {
  const jump = Math.max(0, Math.min(1, (elapsed - 0.08) / 0.4))
  const perch = returning ? 1 - jump : jump
  return {
    x: Math.round(perch * (blue ? -110 : 90)),
    y: Math.round(perch * (blue ? -11 : 26) - 55 * 4 * jump * (1 - jump)),
  }
}

export function fishVisits() {
  let last = -Infinity
  let taps = 0
  let launch = -Infinity
  let x = 0
  let y = 0
  function tap(px: number, py: number, time: number) {
    if (time - launch < 2) return
    taps = time - last > 0.65 ? 1 : taps + 1
    last = time
    if (taps < 3) return
    taps = 0
    launch = time
    // Keep takeoff and landing inside the two pools, even for taps on the falls.
    y = py < 1020 ? 902 : 1180
    x = y === 902 ? Math.max(445, Math.min(542, px)) : Math.max(570, Math.min(735, px))
  }
  function at(time: number) {
    const age = time - launch
    if (age > 1.55) return
    const progress = Math.min(1, age / 0.72)
    return { x, y, age, progress }
  }
  return { tap, at }
}

export function deerPose(elapsed: number) {
  const lift = Math.min(elapsed, (deerDuration - elapsed) * 0.8)
  // Ease away from the water and into the gaze. Pass through level quickly.
  return lift < 0.11 ? 0 : lift < 0.2 ? 1 : lift < 0.27 ? 2 : lift < 0.39 ? 3 : 4
}

export function branchDip(elapsed: number) {
  const age = elapsed - 0.48
  if (age <= 0 || age >= 0.48) return 0
  return Math.round(13 * Math.sin(age * 15) * (1 - age / 0.48) ** 2)
}
