import assert from 'node:assert/strict'
import test from 'node:test'
import { cluePosition } from '../../apps/h5/app/_features/dex/clue-position.js'
import { filterCount } from '../../apps/h5/app/_features/dex/filters.js'
import { decodePrivateImage } from '../../apps/h5/app/_lib/private-image.js'

test('Dex counts active filters independently of ordering and defaults', () => {
  assert.equal(filterCount({}), 0)
  assert.equal(filterCount({ collection: 'all', sort: 'rarity' }), 0)
  assert.equal(filterCount({ collection: 'undiscovered', sort: 'ovr' }), 1)
  assert.equal(filterCount({ collection: 'collected', category: 'birds', rarity: 'rare' }), 3)
})

const panel = { width: 316, height: 140 }
const list = { top: 56, bottom: 610 }
const screen = { width: 390, height: 780 }

test('clue tips follow each column while the panel stays inside the screen', () => {
  for (const left of [10, 137, 264]) {
    const tile = { left, width: 116, top: 108, bottom: 264 }
    const pos = cluePosition(tile, panel, list, screen)
    assert.equal(pos.left + pos.tip, left + tile.width / 2)
    assert.ok(pos.left >= 12 && pos.left + panel.width <= screen.width - 12)
    assert.ok(!pos.above && pos.top > tile.bottom)
  }
})

test('clues flip above the last row and constrain long text on short screens', () => {
  const tile = { left: 10, width: 116, top: 444, bottom: 600 }
  const pos = cluePosition(tile, panel, list, screen)
  assert.ok(pos.above && pos.top + panel.height < tile.top)
  const short = cluePosition(tile, { ...panel, height: 600 }, list, screen)
  assert.ok(short.top >= 12 && short.top + short.maxHeight < tile.top)
})

test('cancelled private images never allocate a URL or start decoding', async (t) => {
  const create = t.mock.method(URL, 'createObjectURL')
  await assert.rejects(decodePrivateImage(new Blob(), AbortSignal.abort()), { name: 'AbortError' })
  assert.equal(create.mock.callCount(), 0)
})

test('private image URLs are released on decode failure and on access loss', async (t) => {
  const revoke = t.mock.method(URL, 'revokeObjectURL')
  let broken = false
  const owner = new AbortController()
  const original = Object.getOwnPropertyDescriptor(globalThis, 'Image')
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'Image', original)
    else Reflect.deleteProperty(globalThis, 'Image')
  })
  Object.defineProperty(globalThis, 'Image', {
    configurable: true,
    value: class {
      async decode() {
        if (broken) throw new Error('invalid image')
      }
    },
  })
  const url = await decodePrivateImage(new Blob(), owner.signal)
  assert.equal(revoke.mock.callCount(), 0)
  broken = true
  await assert.rejects(decodePrivateImage(new Blob(), owner.signal), /invalid image/)
  assert.equal(revoke.mock.callCount(), 1)
  owner.abort()
  assert.equal(revoke.mock.callCount(), 2)
  assert.deepEqual(revoke.mock.calls[1]?.arguments, [url])
})
