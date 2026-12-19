import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

test('only the dedicated admin contract describes management paths and credentials', () => {
  const player = readFileSync('packages/contracts/player.json', 'utf8')
  assert.doesNotMatch(player, /admin/i)
  const admin = JSON.parse(readFileSync('packages/contracts/admin.json', 'utf8'))
  assert.deepEqual(Object.keys(admin.paths).sort(), [
    '/v1/admin/auth/challenges',
    '/v1/admin/auth/sessions',
    '/v1/admin/catalog/identity',
    '/v1/admin/categories',
    '/v1/admin/categories/{id}',
    '/v1/admin/drafts/{id}',
    '/v1/admin/session',
  ])
  assert.deepEqual(admin.components.securitySchemes, {
    admin: { type: 'apiKey', in: 'cookie', name: 'admin' },
  })
  for (const [path, methods] of Object.entries(admin.paths)) {
    if (path.startsWith('/v1/admin/auth/')) continue
    for (const operation of Object.values(methods as Record<string, { security: unknown }>))
      assert.deepEqual(operation.security, [{ admin: [] }])
  }
})
