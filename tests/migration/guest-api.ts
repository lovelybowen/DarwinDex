// Serial fixture for ci/application.sh only. The local services are disposable.
// Never replace a pre-existing cutoff, or remove any value except our fixture.
import assert from 'node:assert/strict'
import { localSql, sample, submit } from '../fixtures/services.js'
import { createApp } from '../../apps/api/src/app.js'

const app = createApp()
const { owner, receipt, replay } = await submit(app)
const { upload } = await sample()

const cutoff = new Date().toISOString()
assert.equal(
  localSql(
    `update public.guest_intake set closed_at = '${cutoff}' where closed_at is null returning source_version`,
  ),
  'guest-v0',
)
try {
  for (const path of ['/v1/uploads', '/v1/observations']) {
    const denied = await app.request(path, {
      method: 'POST',
      headers: { authorization: owner.authorization, 'content-type': 'application/json' },
      body: JSON.stringify(upload),
    })
    assert.equal(denied.status, 403)
    assert.deepEqual(await denied.json(), { code: 'ineligible' })
  }
  const existing = await replay()
  assert.equal(existing.status, 200)
  assert.deepEqual(await existing.json(), receipt)
} finally {
  assert.equal(
    localSql(
      `update public.guest_intake set closed_at = null where closed_at = '${cutoff}' returning source_version`,
    ),
    'guest-v0',
  )
}
