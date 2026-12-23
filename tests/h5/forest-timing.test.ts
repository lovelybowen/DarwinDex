import assert from 'node:assert/strict'
import test from 'node:test'
import {
  birdOffset,
  branchDip,
  deerPose,
  deerDuration,
  drinkingRipple,
  dropTime,
  fishVisits,
} from '../../apps/h5/app/_features/auth/forest-timing.js'

test('deer ripples start on impact and restart when drinking resumes', () => {
  assert.ok(drinkingRipple(dropTime - 0.01) < 0)
  assert.equal(drinkingRipple(dropTime), 0)
  assert.ok(drinkingRipple(deerDuration - 0.01) > 1)
  assert.equal(drinkingRipple(deerDuration), 0)
})

test('both birds land at the start of their return trip', () => {
  for (const blue of [true, false]) {
    const outward = birdOffset(blue, false, 0.6)
    assert.deepEqual(outward, birdOffset(blue, true, 0))
    assert.deepEqual(birdOffset(blue, true, 0.6), birdOffset(blue, false, 0))
    assert.ok(birdOffset(blue, false, 0.28).y < -40)
  }
})

test('three quick water taps launch one fish and leave time for the landing', () => {
  const fish = fishVisits()
  for (const time of [0, 1, 1.2]) fish.tap(400, 750, time)
  assert.equal(fish.at(1.2), undefined)
  fish.tap(400, 750, 1.4)
  for (const time of [1.5, 1.6, 1.7]) fish.tap(900, 1180, time)
  assert.equal(fish.at(1.76)?.y, 902)
  assert.equal(fish.at(2.2)?.progress, 1)
  assert.equal(fish.at(3), undefined)
  for (const time of [4, 4.1, 4.2]) fish.tap(900, 1180, time)
  assert.equal(fish.at(4.2)?.y, 1180)
})

test('the deer passes through all five full-body poses in both directions', () => {
  for (const [i, t] of [0.05, 0.15, 0.23, 0.34, 0.5].entries()) {
    assert.equal(deerPose(t), i)
    assert.equal(deerPose(deerDuration - t / 0.8), i)
  }
  assert.equal(deerPose(deerDuration / 2), 4)
})

test('the twig dips after landing and settles before the next hop', () => {
  assert.equal(branchDip(0.47), 0)
  assert.ok(branchDip(0.56) > 4)
  assert.ok(branchDip(0.76) < 0)
  assert.equal(branchDip(1), 0)
})
