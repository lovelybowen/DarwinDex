import assert from 'node:assert/strict'
import { ActivityPage } from '../../packages/contracts/admin.js'
import { app } from '../fixtures/player.js'

export function activityRequest(
  cookie: string,
  filters: Record<string, string>,
  origin = process.env.ADMIN_ORIGIN!,
) {
  const query = new URLSearchParams({
    from: '2000-01-01T00:00:00Z',
    until: '2100-01-01T00:00:00Z',
    ...filters,
  })
  return app.request('/v1/admin/activity?' + query, { headers: { cookie, origin } })
}

export async function activity(cookie: string, filters: Record<string, string>) {
  const response = await activityRequest(cookie, filters)
  assert.equal(response.status, 200)
  assert.match(response.headers.get('cache-control')!, /no-store/)
  const text = await response.text()
  assert.doesNotMatch(
    text,
    /email@|@example|https?:|photo_key|photoKey|manifest|coordinates|latitude|longitude|verification code|bearer |secret|token|password|data:image|replay_key/i,
  )
  const raw = JSON.parse(text)
  const page = ActivityPage.parse(raw)
  assert.deepEqual(raw, page)
  return page
}
