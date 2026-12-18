import { execFileSync, spawnSync } from 'node:child_process'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { inspect } from './architecture.mjs'

function project(t, files) {
  const root = mkdtempSync(join(tmpdir(), 'architecture-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  function write(path, text) {
    mkdirSync(dirname(join(root, path)), { recursive: true })
    writeFileSync(join(root, path), text)
  }
  write('tsconfig.json', '{"compilerOptions":{"paths":{"@mobile/*":["./apps/h5/app/*"]}}}')
  for (const [path, text] of Object.entries(files)) write(path, text)
  return { root, write }
}

test('resolve type imports, re-exports, dynamic imports and CSS resources across applications', (t) => {
  const { root } = project(t, {
    'apps/h5/app/session.ts': 'export type User = string',
    'apps/h5/app/base.css': '',
    'apps/h5/app/a.ttf': '',
    'apps/h5/app/b.png': '',
    'apps/h5/app/theme.module.css': '',
    'apps/admin/app/badge.module.css':
      ".label { composes: label from '../../h5/app/theme.module.css'; }",
    'apps/admin/app/asset.ts': "new URL('../../h5/app/b.png', import.meta.url)",
    'apps/h5/app/_features/view/view.tsx': "new URL('../../base.css', import.meta.url)",
    'apps/h5/app/home.tsx': "import './base.css'",
    'apps/www/app/page.tsx': "export type {User} from '@mobile/session'",
    'apps/admin/app/client.ts': "type T = import('../../h5/app/session.js').User",
    'apps/admin/app/load.ts': "import('@mobile/session')",
    'apps/admin/app/style.css': `
      /* @import '../../h5/app/ignored.css'; */
      @import "@mobile/base.css" screen;
      @font-face { src: url(../../h5/app/a.ttf?v=2) }
      a { background: url('../../h5/app/b.png#id'), url(/local.png), url(https://example.org/a) }`,
  })
  assert.deepEqual(inspect(root).violations, [
    'cross-app apps/admin/app/asset.ts apps/h5/app/b.png',
    'cross-app apps/admin/app/badge.module.css apps/h5/app/theme.module.css',
    'cross-app apps/admin/app/client.ts apps/h5/app/session.ts',
    'cross-app apps/admin/app/load.ts apps/h5/app/session.ts',
    'cross-app apps/admin/app/style.css apps/h5/app/a.ttf',
    'cross-app apps/admin/app/style.css apps/h5/app/b.png',
    'cross-app apps/admin/app/style.css apps/h5/app/base.css',
    'cross-app apps/www/app/page.tsx apps/h5/app/session.ts',
  ])
})

test('features and server modules expose only their index, shared code stays independent', (t) => {
  const { root } = project(t, {
    'apps/h5/app/_features/cards/index.ts': "export * from './private'",
    'apps/h5/app/_features/cards/private.ts': '',
    'apps/h5/app/_features/dex/view.tsx': "import '../cards'; import '../cards/private'",
    'apps/h5/app/_ui/button.tsx': "import '@mobile/_features/cards'",
    'apps/api/src/modules/profile/index.ts': "export * from './rules.js'",
    'apps/api/src/modules/profile/rules.ts': '',
    'apps/api/src/modules/dex/index.ts': "import '../profile/index.js'; import '../profile/rules.js'",
    'apps/api/src/infrastructure/db.ts': "import '../modules/profile'",
    'packages/ui/button.tsx': "import '@mobile/_features/cards'",
    'tools/storybook/.storybook/main.ts': "import '@mobile/_features/cards/private'",
    'tools/storybook/card.tsx':
      "import '@mobile/_features/cards'; import '@mobile/_features/cards/private'",
  })
  assert.deepEqual(inspect(root).violations, [
    'business-internal apps/api/src/modules/dex/index.ts apps/api/src/modules/profile/rules.ts',
    'business-internal apps/h5/app/_features/dex/view.tsx apps/h5/app/_features/cards/private.ts',
    'business-internal tools/storybook/.storybook/main.ts apps/h5/app/_features/cards/private.ts',
    'business-internal tools/storybook/card.tsx apps/h5/app/_features/cards/private.ts',
    'cross-app packages/ui/button.tsx apps/h5/app/_features/cards/index.ts',
    'shared-business apps/api/src/infrastructure/db.ts apps/api/src/modules/profile/index.ts',
    'shared-business apps/h5/app/_ui/button.tsx apps/h5/app/_features/cards/index.ts',
  ])
})

test('workspace consumers use declared exports, including types and styles', (t) => {
  const { root } = project(t, {
    'packages/ui/package.json': JSON.stringify({
      name: '@darwindex/ui',
      exports: { '.': './index.tsx', './theme.css': './theme.css' },
    }),
    'packages/ui/index.tsx': "export * from './internal'",
    'packages/ui/internal.ts': '',
    'packages/ui/theme.css': '',
    'apps/h5/app/page.tsx':
      "import '@darwindex/ui'; import '@darwindex/ui/theme.css'; import '../../../packages/ui/internal'",
    'tools/storybook/example.tsx': "export type {T} from '@darwindex/ui/internal'",
    'apps/www/app/bad.ts': "import '@darwindex/admin'",
    'apps/admin/app/view.tsx': "import type {paths} from '@darwindex/contracts/player'",
  })
  mkdirSync(join(root, 'node_modules/@darwindex'), { recursive: true })
  symlinkSync(join(root, 'packages/ui'), join(root, 'node_modules/@darwindex/ui'))
  assert.deepEqual(inspect(root).violations, [
    'contract-audience apps/admin/app/view.tsx @darwindex/contracts/player',
    'cross-app apps/www/app/bad.ts @darwindex/admin',
    'package-export apps/h5/app/page.tsx packages/ui/internal.ts',
    'package-export tools/storybook/example.tsx @darwindex/ui/internal',
  ])
})

test('report each circular edge including types, CSS, and mutually dependent business areas', (t) => {
  const { root } = project(t, {
    'packages/ui/a.tsx': "import type {B} from './b'",
    'packages/ui/b.ts': "export * from './a'",
    'tools/example/a.css': "@import url('./b.css');",
    'tools/example/b.css': "@import 'a.css';",
    'apps/api/src/modules/a/index.ts': '',
    'apps/api/src/modules/b/index.ts': '',
    'apps/api/src/modules/a/read.ts': "import '../b'",
    'apps/api/src/modules/b/read.ts': "import '../a'",
  })
  assert.deepEqual(inspect(root).violations, [
    'cycle apps/api/src/modules/a/read.ts apps/api/src/modules/b/index.ts',
    'cycle apps/api/src/modules/b/read.ts apps/api/src/modules/a/index.ts',
    'cycle packages/ui/a.tsx packages/ui/b.ts',
    'cycle packages/ui/b.ts packages/ui/a.tsx',
    'cycle tools/example/a.css tools/example/b.css',
    'cycle tools/example/b.css tools/example/a.css',
  ])
})

test('tasks and model adapters cannot pull in HTTP or workflow runtimes through another file', (t) => {
  const { root } = project(t, {
    'packages/runtime/package.json': '{"name":"@darwindex/runtime","exports":"./index.ts"}',
    'packages/runtime/index.ts': "export * from '@workflow/core'",
    'packages/jobs/run.tsx':
      "import '@darwindex/runtime'; import './helper'; import type {Context} from 'hono'",
    'packages/jobs/helper.ts': "import('workflow/api')",
    'packages/ai/model.ts': "require('@hono/zod-openapi')",
    'apps/api/workflows/run.ts': "import 'workflow'; import 'hono'",
  })
  mkdirSync(join(root, 'node_modules/@darwindex'), { recursive: true })
  symlinkSync(join(root, 'packages/runtime'), join(root, 'node_modules/@darwindex/runtime'))
  assert.deepEqual(inspect(root).violations, [
    'task-runtime packages/ai/model.ts @hono/zod-openapi',
    'task-runtime packages/jobs/helper.ts workflow/api',
    'task-runtime packages/jobs/run.tsx hono',
    'task-runtime packages/runtime/index.ts @workflow/core',
  ])
})

test('size warnings start one line above each limit, ignoring generated output, migrations and data', (t) => {
  const cases = {
    'packages/ui/button.tsx': 300,
    'apps/h5/app/_hooks/use-camera.ts': 150,
    'apps/api/src/modules/cards/queries.ts': 300,
    'tools/storybook/theme.css': 400,
    'tests/api/cards.test.ts': 500,
  }
  const { root, write } = project(t, {
    'packages/design/tokens.css': '\n'.repeat(500),
    'apps/api/src/database.types.ts': '\n'.repeat(1000),
    'apps/api/src/migrations/seed.ts': '\n'.repeat(500),
    'apps/api/src/catalog.data.ts': 'export const data = [\n' + '1,\n'.repeat(500) + ']',
  })
  for (const [file, n] of Object.entries(cases)) write(file, '\n'.repeat(n))
  assert.deepEqual(inspect(root).warnings, [])
  for (const [file, n] of Object.entries(cases)) write(file, '\n'.repeat(n) + '/* end */')
  const result = inspect(root)
  assert.deepEqual(result.violations, [])
  assert.deepEqual(result.warnings, [
    'apps/api/src/modules/cards/queries.ts 301/300',
    'apps/h5/app/_hooks/use-camera.ts 151/150',
    'packages/ui/button.tsx 301/300',
    'tests/api/cards.test.ts 501/500',
    'tools/storybook/theme.css 401/400',
  ])
})

test('CI rejects new or stale exceptions and cannot reinstate a deleted edge even with its old record', (t) => {
  const source = 'apps/admin/app/style.css'
  const file = 'ci/architecture-exceptions.json'
  const css = "@import '../../h5/app/global.css';"
  const record = '{"cross-app apps/admin/app/style.css apps/h5/app/global.css":"#165"}'
  const { root, write } = project(t, {
    [source]: css,
    'apps/h5/app/global.css': '',
    [file]: record,
  })
  const git = (...args) => execFileSync('git', args, { cwd: root })
  git('init', '-q')
  function commit() {
    git('add', '.')
    git('-c', 'user.name=Test', '-c', 'user.email=test@example.org', 'commit', '-qm', 'baseline')
  }
  function check(status, message) {
    const result = spawnSync(process.execPath, [join(import.meta.dirname, 'check-architecture.mjs')], {
      cwd: root,
      encoding: 'utf8',
      env: { ...process.env, BASE_SHA: 'HEAD' },
    })
    assert.equal(result.status, status, result.stderr)
    assert.match(result.stderr, message)
  }
  commit()
  check(0, /^$/)
  write(source, '')
  check(1, /stale.*global.css/)
  write(file, '{}')
  check(0, /^$/)
  commit()
  write(source, css)
  check(1, /cross-app.*global.css/)
  write(file, record)
  check(1, /new exception.*global.css/)
})

test('shared UI stays independent during migration, including flat sources, styles and contracts', (t) => {
  const { root } = project(t, {
    'apps/h5/app/_ui/view.tsx':
      "import '../_lib/i18n'; import '../scan-flow'; import '../scanner.module.css'; import '@darwindex/contracts/player'",
    'apps/h5/app/_lib/i18n.ts': '',
    'apps/h5/app/scan-flow.tsx': '',
    'apps/h5/app/scanner.module.css': '',
    'apps/h5/app/_features/cards/index.mjs': '',
    'apps/h5/app/_features/dex/card.ts': "import '../cards/index.mjs'",
    'apps/h5/app/page.tsx': "import '../../../tests/helper'",
    'tests/helper.ts': "import '../apps/h5/app/page'",
  })
  assert.deepEqual(inspect(root).violations, [
    'business-internal apps/h5/app/_features/dex/card.ts apps/h5/app/_features/cards/index.mjs',
    'development-only apps/h5/app/page.tsx tests/helper.ts',
    'shared-business apps/h5/app/_ui/view.tsx @darwindex/contracts/player',
    'shared-business apps/h5/app/_ui/view.tsx apps/h5/app/scan-flow.tsx',
    'shared-business apps/h5/app/_ui/view.tsx apps/h5/app/scanner.module.css',
  ])
})

test('image-set candidates and wrapped literals are still static dependencies', (t) => {
  const { root } = project(t, {
    'apps/admin/app/menu.css':
      'a { background: image-set("../../h5/app/pic.png" 1x, url(/local.png) 2x) }',
    'apps/h5/app/pic.png': '',
    'apps/h5/app/page.tsx': '',
    'apps/www/app/page.tsx': "import(('../../h5/app/page' as const))",
  })
  assert.deepEqual(inspect(root).violations, [
    'cross-app apps/admin/app/menu.css apps/h5/app/pic.png',
    'cross-app apps/www/app/page.tsx apps/h5/app/page.tsx',
  ])
})

test('types cannot hide task runtime dependencies behind conditional exports', (t) => {
  const { root } = project(t, {
    'packages/runtime/package.json': JSON.stringify({
      name: '@darwindex/runtime',
      exports: { '.': { types: './index.d.ts', import: './index.js', require: './index.cjs' } },
    }),
    'packages/runtime/index.d.ts': 'export type T = string',
    'packages/runtime/index.js': "import 'workflow'",
    'packages/runtime/index.cjs': "require('node:http2')",
    'packages/jobs/run.ts':
      "import '@darwindex/runtime'; require('@darwindex/runtime'); import type {T} from '@darwindex/runtime'",
  })
  mkdirSync(join(root, 'node_modules/@darwindex'), { recursive: true })
  symlinkSync(join(root, 'packages/runtime'), join(root, 'node_modules/@darwindex/runtime'))
  assert.deepEqual(inspect(root).violations, [
    'task-runtime packages/runtime/index.cjs node:http2',
    'task-runtime packages/runtime/index.js workflow',
  ])
})

test('a standalone Hook in TSX uses the Hook limit even with a neutral filename', (t) => {
  const { root } = project(t, {
    'apps/h5/app/camera.tsx': 'export function useCamera() {}' + '\n'.repeat(152),
  })
  assert.deepEqual(inspect(root).warnings, ['apps/h5/app/camera.tsx 152/150'])
})
