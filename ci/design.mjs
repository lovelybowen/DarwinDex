import { readFileSync } from 'node:fs'
import ts from 'typescript'
import { join } from 'node:path'
import postcss from 'postcss'
import opentype from 'opentype.js'
import { imports } from './dependencies.mjs'
import { parse } from 'yaml'

const design = parse(readFileSync('DESIGN.md', 'utf8').split('---')[1])
for (const component of Object.values(design.components)) {
  for (const value of Object.values(component)) {
    const ref = /^\{(\w+)\.([\w-]+)\}$/.exec(value)
    if (ref && !design[ref[1]]?.[ref[2]]) throw new Error('Unknown design token ' + value)
  }
}

const designRoot = 'packages/design'
const entries = JSON.parse(readFileSync(join(designRoot, 'package.json'), 'utf8')).exports
const fonts = new Map()

function checkFaces(name, expected) {
  const file = join(designRoot, 'fonts', name + '.css')
  if (entries['./fonts/' + name + '.css'] !== './fonts/' + name + '.css')
    throw new Error('Missing public export for ' + file)
  const css = postcss.parse(readFileSync(file, 'utf8'), { from: file })
  css.walkAtRules('font-face', (face) => {
    const declarations = Object.fromEntries(face.nodes.map((d) => [d.prop, d.value]))
    const family = declarations['font-family']?.replace(/['"]/g, '')
    const path = expected[family]
    if (
      !path ||
      declarations.src?.replace(/['"]/g, '') !== `url(./${path})` ||
      declarations['font-display'] !== 'swap'
    )
      throw new Error(`${file} must load ${family} from ${path} with swap`)
    const font = opentype.loadSync(join(designRoot, 'fonts', path))
    if (font.names.fontFamily.en !== family) throw new Error('Wrong font family in ' + path)
    fonts.set(path, { font, entry: name })
    delete expected[family]
  })
  if (Object.keys(expected).length) throw new Error('Missing font-face in ' + file)
}

checkFaces('field', { FieldPixel: 'FieldPixel.otf' })
checkFaces('www', { FieldPixel: 'FieldPixel-www.otf' })
checkFaces('latin', { 'Press Start 2P': 'PressStart2P-Regular.ttf', VT323: 'VT323-Regular.ttf' })

const subsets = { h5: 'field', admin: 'field', www: 'www' }
for (const [app, subset] of Object.entries(subsets)) {
  for (const family of ['FieldPixel', 'PressStart2P', 'VT323']) {
    const license = `apps/${app}/public/licenses/${family}-OFL.txt`
    const source = family === 'FieldPixel' && subset === 'www' ? 'FieldPixel-www' : family
    const original = readFileSync(join(designRoot, 'fonts', source + '-OFL.txt'))
    if (!original.equals(readFileSync(license))) throw new Error('Wrong license: ' + license)
  }
  const layout = `apps/${app}/app/layout.tsx`
  const styles = imports(layout, readFileSync(layout, 'utf8')).map(([name]) => name)
  const required = ['latin', subset].map((entry) => `@darwindex/design/fonts/${entry}.css`)
  for (const name of required) {
    if (!styles.includes(name)) throw new Error(layout + ' must import ' + name)
  }
  for (const name of styles) {
    if (name.startsWith('@darwindex/design/fonts/') && !required.includes(name))
      throw new Error(layout + ' must not import ' + name)
  }
}

// Static literal text includes accessible names, both branches of translations and template fragments.
function staticText(path) {
  const text = readFileSync(path, 'utf8')
  let copy = ''
  if (path.endsWith('.css')) {
    const css = postcss.parse(text, { from: path })
    css.walkAtRules(/^font-face$/i, () => {
      throw new Error('Use packages/design/fonts in ' + path)
    })
    css.walkDecls(({ prop, value }) => {
      if (
        /#([0-9a-f]{3,8})\b|(?:rgb|hsl)a?\(/i.test(value) ||
        /^font-family$/i.test(prop) ||
        (/^font$/i.test(prop) && !/^(?:var\(|inherit$)/.test(value))
      )
        throw new Error('Use DESIGN.md colors and typography in ' + path)
      if (prop === 'content')
        copy += value.replace(/\\([a-f\d]{1,6})\s?/gi, (_, hex) =>
          String.fromCodePoint(parseInt(hex, 16)),
        )
    })
  } else {
    function visit(node) {
      if (ts.isStringLiteralLike(node) || ts.isTemplateLiteralToken(node) || ts.isJsxText(node))
        copy += node.text
      ts.forEachChild(node, visit)
    }
    visit(ts.createSourceFile(path, text, ts.ScriptTarget.Latest))
  }
  return copy.replace(/&#(x[\da-f]+|\d+);/gi, (_, code) =>
    String.fromCodePoint(Number(/^x/i.test(code) ? '0' + code : code)),
  )
}

// Only the exact source, face and character combinations recorded in #193 may fall back.
const fallbacks = JSON.parse(readFileSync(new URL('./font-fallbacks.json', import.meta.url), 'utf8'))
const roots = ['packages/ui/**/*', ...Object.keys(subsets).map((app) => 'apps/' + app + '/app/**/*')]
for (const path of ts.sys.readDirectory(
  '.',
  ['.css', '.tsx', '.ts', '.jsx', '.js'],
  ['**/node_modules/**', '**/dist/**'],
  roots,
)) {
  const chars = [...new Set(staticText(path))].filter((c) => c.codePointAt(0) >= 32)
  for (const [file, { font, entry }] of fonts) {
    const family = font.names.fontFamily.en
    const chinese = family === 'FieldPixel'
    if (chinese && path.startsWith('apps/') && subsets[path.split('/')[1]] !== entry) continue
    const missing = chars.filter(
      (c) =>
        (chinese || !/[\p{Script=Han}\u3000-\u303f\uff01-\uff60]/u.test(c)) && !font.charToGlyphIndex(c),
    )
    const known = fallbacks[path]?.[family] ?? ''
    if (missing.sort().join('') !== [...known].sort().join(''))
      throw new Error(`${path}: ${file} missing "${missing.join('')}", expected "${known}"`)
  }
  delete fallbacks[path]
}
if (Object.keys(fallbacks).length) throw new Error('Stale font fallbacks: ' + Object.keys(fallbacks))
