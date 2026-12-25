import assert from 'node:assert/strict'
import test from 'node:test'
import {
  birdOffset,
  branchDip,
  deerHead,
  respondToDeer,
  deerDuration,
  drinkingRipple,
  dropTime,
  fishVisits,
} from '../../packages/ui/forest/forest-timing.js'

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
  for (const time of [7, 7.1, 7.2]) fish.tap(1110, 662, time, true)
  assert.equal(fish.at(7.2)?.y, 794)
  assert.equal(fish.at(7.2)?.x, 1110)
})

test('ambient fish vary by pool and defer to a triple tap', () => {
  assert.equal(fishVisits().at(60), undefined)
  const wide = fishVisits(() => 0)
  assert.equal(wide.at(4.99, true), undefined)
  assert.equal(wide.at(5, true)?.direction, -1)
  assert.equal(wide.at(5.3, true)?.y, 798)
  assert.equal(wide.at(18, true), undefined)
  wide.tap(1200, 815, 18.8, true)
  wide.tap(1200, 815, 18.9, true)
  assert.equal(wide.at(19, true), undefined)
  wide.tap(1200, 815, 19.1, true)
  assert.equal(wide.at(19.2, true)?.y, 815)
  assert.equal(wide.at(33, true), undefined)
  assert.equal(wide.at(33.2, true)?.y, 798)
  assert.equal(fishVisits(() => 0).at(5)?.y, 902)
  assert.equal(fishVisits(() => 0.75).at(8)?.y, 1180)
})

// Preserve the scenario ID across the redesign. Now checks that the deer passes through all five full-body poses in both directions.
test('the deer passes through all five full-body poses in both directions', () => {
  const rest = deerHead(0)
  const up = deerHead(1)
  assert.equal(up.lift, 1)
  assert.deepEqual(deerHead(deerDuration), rest)
  let previous = rest
  for (let i = 1; i <= 85; i++) {
    const head = deerHead(i / 25)
    assert.ok(head.x >= 434 && head.x <= 485)
    assert.ok(head.y >= 337 && head.y <= 626)
    assert.ok(Math.hypot(head.x - previous.x, head.y - previous.y) <= 34)
    const resumed = deerHead(respondToDeer(i / 25))
    assert.ok(Math.hypot(resumed.x - head.x, resumed.y - head.y) < 0.001)
    previous = head
  }
})

test('the twig dips after landing and settles before the next hop', () => {
  assert.equal(branchDip(0.47), 0)
  assert.ok(branchDip(0.56) > 4)
  assert.ok(branchDip(0.76) < 0)
  assert.equal(branchDip(1), 0)
})
