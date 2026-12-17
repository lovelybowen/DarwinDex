import assert from 'node:assert/strict'
import test from 'node:test'
import { beforeReply, whileHeld } from './concurrency.js'

test('failed browser steps release every waiting route', async () => {
  const resumed: number[] = []
  await assert.rejects(
    whileHeld(async (release) => {
      for (const tab of [1, 2]) void release.then(() => resumed.push(tab))
      throw new Error('interrupted')
    }),
    /interrupted/,
  )
  assert.deepEqual(resumed, [1, 2])
})

test('interception fails on missed requests and restores fetch on actor failure', async (t) => {
  const fetch = globalThis.fetch
  t.after(() => {
    globalThis.fetch = fetch
  })
  const upstream = async () =>
    Object.defineProperty(new Response(), 'url', { value: 'http://localhost/read?q=1' })
  globalThis.fetch = upstream
  const events: string[] = []
  const read = async () => {
    await globalThis.fetch('http://localhost/read')
    events.push('read')
  }
  await assert.rejects(
    beforeReply('/missing', read, async () => assert.fail()),
    /without reaching/,
  )
  assert.equal(globalThis.fetch, upstream)
  await assert.rejects(
    beforeReply('/read', read, async () => {
      events.push('other')
      await read()
      throw new Error('revocation failed')
    }),
    /revocation failed/,
  )
  assert.deepEqual(events, ['read', 'other', 'read', 'read'])
  assert.equal(globalThis.fetch, upstream)
})
