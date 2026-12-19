import assert from 'node:assert/strict'
import { test } from 'node:test'
import { localGuestEnabled } from '../../../apps/h5/app/guest/local.js'

test('legacy tester flag cannot expose the guest sample on remote services', (t) => {
  const original = process.env
  t.after(() => {
    process.env = original
  })
  process.env = { NODE_ENV: 'test', NEXT_PUBLIC_DEVELOP_TESTERS: '1' }
  assert.equal(localGuestEnabled(), false)
  for (const port of [56321, 56421]) {
    process.env.NEXT_PUBLIC_SUPABASE_URL = `http://127.0.0.1:${port}`
    process.env.NEXT_PUBLIC_API_URL = 'https://api.example.test'
    assert.equal(localGuestEnabled(), false)
    process.env.NEXT_PUBLIC_API_URL = 'http://127.0.0.1:56324'
    assert.equal(localGuestEnabled(), true)
  }
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://auth.example.test'
  assert.equal(localGuestEnabled(), false)
})
