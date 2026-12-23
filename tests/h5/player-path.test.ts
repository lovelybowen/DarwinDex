import assert from 'node:assert/strict'
import test from 'node:test'
import { cardPath, paths, playerRoute } from '../../apps/h5/app/_lib/player-path.js'

test('player screens have unique paths without query strings or fragments', () => {
  for (const [page, path] of Object.entries(paths)) {
    assert.match(path, /^\/[a-z-]+(?:\/[a-z-]+)*$/)
    assert.deepEqual(playerRoute(path), { page })
  }
  assert.equal(playerRoute('/login/unknown'), undefined)
  assert.equal(playerRoute('/guest'), undefined)
})

test('card paths preserve the source list and reject incomplete or unrelated paths', () => {
  for (const page of ['dex', 'collected', 'paused', 'rare'] as const) {
    const path = cardPath(paths[page], 'species-1', 'card-2')
    assert.equal(path, paths[page] + '/species-1/cards/card-2')
    assert.equal(cardPath(path, 'species-1', 'card-3'), paths[page] + '/species-1/cards/card-3')
    assert.deepEqual(playerRoute(path), {
      page,
      card: { speciesId: 'species-1', id: 'card-2' },
    })
  }
  assert.equal(cardPath('/login', 'a', 'b'), undefined)
  for (const path of ['/dex/a/cards', '/login/a/cards/b', '/dex/a/cards/b/c', '/dex/../cards/b'])
    assert.equal(playerRoute(path), undefined)
})
