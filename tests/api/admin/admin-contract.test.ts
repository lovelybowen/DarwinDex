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
    '/v1/admin/budgets',
    '/v1/admin/catalog/identity',
    '/v1/admin/session',
  ])
  assert.deepEqual(admin.components.securitySchemes, {
    admin: { type: 'apiKey', in: 'cookie', name: 'admin' },
  })
  for (const operation of Object.values<{ security: unknown }>({
    ...admin.paths['/v1/admin/session'],
    budgets: admin.paths['/v1/admin/budgets'].get,
    changeBudget: admin.paths['/v1/admin/budgets'].post,
    catalog: admin.paths['/v1/admin/catalog/identity'].post,
  }))
    assert.deepEqual(operation.security, [{ admin: [] }])
})
