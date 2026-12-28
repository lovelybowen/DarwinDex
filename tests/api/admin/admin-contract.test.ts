import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

test('only the dedicated admin contract describes management paths and credentials', () => {
  const player = readFileSync('packages/contracts/player.json', 'utf8')
  assert.doesNotMatch(player, /admin/i)
  const admin = JSON.parse(readFileSync('packages/contracts/admin.json', 'utf8'))
  assert.deepEqual(Object.keys(admin.paths).sort(), [
    '/v1/admin/activity',
    '/v1/admin/auth/challenges',
    '/v1/admin/auth/sessions',
    '/v1/admin/batch-estimates',
    '/v1/admin/batches',
    '/v1/admin/batches/{id}',
    '/v1/admin/batches/{id}/retry',
    '/v1/admin/budgets',
    '/v1/admin/cards/{id}/illustration',
    '/v1/admin/catalog/identity',
    '/v1/admin/categories',
    '/v1/admin/categories/{id}',
    '/v1/admin/dashboard',
    '/v1/admin/dashboard/growth',
    '/v1/admin/drafts/{id}',
    '/v1/admin/drafts/{id}/assets',
    '/v1/admin/drafts/{id}/draw',
    '/v1/admin/drafts/{id}/generate',
    '/v1/admin/drafts/{id}/quality',
    '/v1/admin/drafts/{id}/review',
    '/v1/admin/feedback',
    '/v1/admin/feedback/{id}/attachments/{assetId}',
    '/v1/admin/library',
    '/v1/admin/operations/{id}',
    '/v1/admin/players',
    '/v1/admin/players/{id}',
    '/v1/admin/players/{id}/dex',
    '/v1/admin/players/{id}/disable',
    '/v1/admin/players/{id}/grants',
    '/v1/admin/players/{id}/restore',
    '/v1/admin/rarity-suggestions',
    '/v1/admin/rarity-suggestions/{id}',
    '/v1/admin/release-previews',
    '/v1/admin/releases',
    '/v1/admin/releases/{id}',
    '/v1/admin/rollback-previews',
    '/v1/admin/rollbacks',
    '/v1/admin/scans',
    '/v1/admin/scans/{id}',
    '/v1/admin/scans/{id}/illustration',
    '/v1/admin/scans/{id}/original',
    '/v1/admin/session',
    '/v1/admin/settings',
    '/v1/admin/species/{id}/pause',
    '/v1/admin/species/{id}/resume',
  ])
  const stats = admin.components.schemas.DraftContent.properties.stats
  assert.equal(stats.minItems, 6)
  assert.equal(stats.maxItems, 6)
  const fields = ['en', 'zh', 'icon', 'position', 'enabled']
  const create = admin.paths['/v1/admin/categories'].post.requestBody.content['application/json'].schema
  const update =
    admin.paths['/v1/admin/categories/{id}'].patch.requestBody.content['application/json'].schema
  for (const [schema, additional] of [
    [create, ['requestId']],
    [update, ['version']],
    [admin.components.schemas.Category, ['id', 'version', 'species']],
  ]) {
    assert.equal(schema.additionalProperties, false)
    assert.deepEqual(Object.keys(schema.properties).sort(), [...fields, ...additional].sort())
    assert.deepEqual([...schema.required].sort(), [...fields, ...additional].sort())
  }
  assert.deepEqual(admin.components.securitySchemes, {
    admin: { type: 'apiKey', in: 'cookie', name: 'admin' },
  })
  for (const [path, methods] of Object.entries(admin.paths)) {
    if (path.startsWith('/v1/admin/auth/')) continue
    for (const operation of Object.values(methods as Record<string, { security: unknown }>))
      assert.deepEqual(operation.security, [{ admin: [] }])
  }
})
