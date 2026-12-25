import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import test from 'node:test'

function project(t) {
  const cwd = mkdtempSync(join(tmpdir(), 'design-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  for (const path of [
    'DESIGN.md',
    'ci/font-fallbacks.json',
    'packages/design',
    'packages/ui',
    ...['h5', 'admin', 'www'].flatMap((app) => [`apps/${app}/app`, `apps/${app}/public/licenses`]),
  ])
    cpSync(path, join(cwd, path), { recursive: true })
  return {
    write(file, text) {
      mkdirSync(dirname(join(cwd, file)), { recursive: true })
      writeFileSync(join(cwd, file), text)
    },
    rejects(reason) {
      const result = spawnSync(process.execPath, [resolve('ci/design.mjs')], { cwd, encoding: 'utf8' })
      assert.equal(result.status, 1, result.stderr)
      assert.match(result.stderr, reason)
    },
  }
}

test('website must load its own subset even when the other path exists', (t) => {
  const fixture = project(t)
  const layout = 'apps/www/app/[lang]/layout.tsx'
  fixture.write(layout, readFileSync(layout, 'utf8').replace('www.css', 'field.css'))
  fixture.rejects(/apps\/www\/app\/\[lang\]\/layout.tsx.*www.css/)
})

test('broken font-face URL fails before the build', (t) => {
  const fixture = project(t)
  const file = 'packages/design/fonts/latin.css'
  fixture.write(file, readFileSync(file, 'utf8').replace('VT323-Regular.ttf', 'removed.ttf'))
  fixture.rejects(/latin.css.*VT323-Regular.ttf/)
})

test('shared UI styles cannot bypass the design tokens', (t) => {
  const fixture = project(t)
  fixture.write('packages/ui/button.css', '.key { font: 12px Arial; }')
  fixture.rejects(/typography in packages\/ui\/button.css/)
})

test('new shared copy must work with both subsets, including escaped literals', (t) => {
  const fixture = project(t)
  fixture.write('packages/ui/button.tsx', String.raw`export const label = '\u4e13'`)
  fixture.rejects(/packages\/ui\/button.tsx.*FieldPixel.otf.*专/)
})

test('reject symbols missing from a Latin face even when the website subset has them', (t) => {
  const fixture = project(t)
  fixture.write('apps/www/app/_features/example/title.ts', "export const label = 'Next ↓'")
  fixture.rejects(/title.ts.*VT323-Regular.ttf.*↓/)
})

test('a new admin label cannot inherit the sign-in fallback', (t) => {
  const fixture = project(t)
  fixture.write('apps/admin/app/_ui/link.tsx', 'export const link = <a>工作区</a>')
  fixture.rejects(/link.tsx.*FieldPixel.otf.*工/)
})

test('reusing a missing character in the same file needs review', (t) => {
  const fixture = project(t)
  const path = 'apps/admin/app/page.tsx'
  fixture.write(path, readFileSync(path, 'utf8') + '\nexport const hint = "工作区"')
  fixture.rejects(/page.tsx.*FieldPixel.otf.*"工":2/)
})

test('removing a repeated symbol leaves a stale occurrence', (t) => {
  const fixture = project(t)
  const path = 'apps/www/app/_features/documents/credits.tsx'
  fixture.write(path, readFileSync(path, 'utf8').replace('{children} ↗', '{children}'))
  fixture.rejects(
    /apps\/www\/app\/_features\/documents\/credits\.tsx: PressStart2P-Regular\.ttf.*expected.*"↗":2/,
  )
})

test('cannot import both Chinese subsets in one app', (t) => {
  const fixture = project(t)
  const layout = 'apps/admin/app/layout.tsx'
  fixture.write(layout, readFileSync(layout, 'utf8') + "\nimport '@darwindex/design/fonts/www.css'")
  fixture.rejects(/apps\/admin\/app\/layout.tsx.*www.css/)
})

test('public license must correspond to the selected subset', (t) => {
  const fixture = project(t)
  fixture.write(
    'apps/admin/public/licenses/FieldPixel-OFL.txt',
    readFileSync('apps/www/public/licenses/FieldPixel-OFL.txt'),
  )
  fixture.rejects(/apps\/admin\/public\/licenses\/FieldPixel-OFL.txt/)
})

test('numeric JSX character references are checked as rendered text', (t) => {
  const fixture = project(t)
  fixture.write('apps/h5/app/_ui/button.tsx', 'export const label = <button>&#x4e13;</button>')
  fixture.rejects(/button.tsx.*FieldPixel.otf.*专/)
})

test('named JSX entities are checked as rendered text', (t) => {
  const fixture = project(t)
  fixture.write('apps/admin/app/button.tsx', 'export const label = <button>&hearts;</button>')
  fixture.rejects(/button.tsx.*FieldPixel.otf.*♥/)
})

test('a stylesheet outside the root layout cannot add the other subset', (t) => {
  const fixture = project(t)
  fixture.write('apps/h5/app/other.css', '@import "@darwindex/design/fonts/www.css";')
  fixture.rejects(/other.css.*www.css/)
})

test('a type query cannot load the required stylesheet', (t) => {
  const fixture = project(t)
  const layout = 'apps/h5/app/layout.tsx'
  fixture.write(
    layout,
    readFileSync(layout, 'utf8').replace(
      "import '@darwindex/design/fonts/field.css'",
      "type Face = typeof import('@darwindex/design/fonts/field.css')",
    ),
  )
  fixture.rejects(/layout.tsx.*field.css/)
})

test('reject obsolete face exceptions even when their file still exists', (t) => {
  const fixture = project(t)
  const path = 'ci/font-fallbacks.json'
  const fallback = JSON.parse(readFileSync(path, 'utf8'))
  fallback['apps/admin/app/page.tsx'].OldFace = { 切: 1 }
  fixture.write(path, JSON.stringify(fallback))
  fixture.rejects(/Stale font fallbacks.*page.tsx/)
})

test('the shared Latin stylesheet must not pull in a Chinese subset', (t) => {
  const fixture = project(t)
  const file = 'packages/design/fonts/latin.css'
  fixture.write(file, '@import "./www.css";\n' + readFileSync(file, 'utf8'))
  fixture.rejects(/latin.css.*font-face/)
})
