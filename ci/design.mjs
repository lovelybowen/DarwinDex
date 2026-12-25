import { isDeepStrictEqual } from 'node:util'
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
  for (const face of css.nodes) {
    if (face.type === 'comment') continue
    if (face.type !== 'atrule' || face.name !== 'font-face')
      throw new Error(file + ' must only contain font-face declarations')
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
  }
  if (Object.keys(expected).length) throw new Error('Missing font-face in ' + file)
}

checkFaces('field', { FieldPixel: 'FieldPixel.otf' })
checkFaces('www', { FieldPixel: 'FieldPixel-www.otf' })
checkFaces('latin', { 'Press Start 2P': 'PressStart2P-Regular.ttf', VT323: 'VT323-Regular.ttf' })

const subsets = { h5: 'field', admin: 'field', www: 'www' }
const layouts = new Set()
for (const [app, subset] of Object.entries(subsets)) {
  for (const [file, { font, entry }] of fonts) {
    if (entry !== 'latin' && entry !== subset) continue
    const family = font.names.fontFamily.en.replaceAll(' ', '')
    const license = `apps/${app}/public/licenses/${family}-OFL.txt`
    const source = file.replace(/(-Regular)?\.[ot]tf$/, '')
    const original = readFileSync(join(designRoot, 'fonts', source + '-OFL.txt'))
    if (!original.equals(readFileSync(license))) throw new Error('Wrong license: ' + license)
  }
  const layout = app === 'www' ? 'apps/www/app/[lang]/layout.tsx' : `apps/${app}/app/layout.tsx`
  layouts.add(layout)
  const text = readFileSync(layout, 'utf8')
  const styles = ts
    .createSourceFile(layout, text, ts.ScriptTarget.Latest)
    .statements.filter((node) => ts.isImportDeclaration(node) && !node.importClause)
    .map((node) => node.moduleSpecifier.text)
  const required = ['latin', subset].map((entry) => `@darwindex/design/fonts/${entry}.css`)
  for (const name of required) {
    if (!styles.includes(name)) throw new Error(layout + ' must import ' + name)
  }
  for (const name of fontImports(layout, text)) {
    if (!required.includes(name)) throw new Error(layout + ' must not import ' + name)
  }
}

function fontImports(path, text) {
  return imports(path, text)
    .map(([name]) => name)
    .filter((name) => name.startsWith('@darwindex/design/fonts/'))
}

// Static literal text includes accessible names, both branches of translations and template fragments.
function staticText(path) {
  const text = readFileSync(path, 'utf8')
  if (!layouts.has(path)) {
    const [unexpected] = fontImports(path, text)
    if (unexpected) throw new Error(path + ' must not import ' + unexpected)
  }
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
    // Let the JSX compiler decode named and numeric entities, but only in JSX.
    const source =
      /&#?\w+;/.test(text) && /\.[jt]sx$/.test(path)
        ? ts.transpileModule(text, {
            fileName: path,
            compilerOptions: { target: ts.ScriptTarget.ESNext, jsx: ts.JsxEmit.ReactJSX },
          }).outputText
        : text
    visit(ts.createSourceFile(path, source, ts.ScriptTarget.Latest))
  }
  return copy
}

// Check totals per file, face and code point. Equal-count replacements need review (#193).
const fallbacks = JSON.parse(readFileSync('ci/font-fallbacks.json', 'utf8'))
const roots = ['packages/ui/**/*', ...Object.keys(subsets).map((app) => 'apps/' + app + '/app/**/*')]
for (const path of ts.sys.readDirectory(
  '.',
  ['.css', '.tsx', '.ts', '.jsx', '.js', '.mts', '.cts', '.cjs', '.mjs'],
  ['**/node_modules/**', '**/dist/**'],
  roots,
)) {
  const chars = [...staticText(path)].filter((c) => c.codePointAt(0) >= 32)
  for (const [file, { font, entry }] of fonts) {
    const family = font.names.fontFamily.en
    const chinese = family === 'FieldPixel'
    if (chinese && path.startsWith('apps/') && subsets[path.split('/')[1]] !== entry) continue
    const missing = chars.filter(
      (c) =>
        (chinese || !/[\p{Script=Han}\u3000-\u303f\uff01-\uff60]/u.test(c)) && !font.charToGlyphIndex(c),
    )
    const counts = {}
    for (const char of missing) counts[char] = (counts[char] ?? 0) + 1
    // Shared text must pass both FieldPixel subsets, whose glyph coverage differs.
    const face = entry === 'www' && path.startsWith('packages/') ? file : family
    const known = fallbacks[path]?.[face] ?? {}
    if (!isDeepStrictEqual(counts, known))
      throw new Error(
        `${path}: ${file} missing ${JSON.stringify(counts)}, expected ${JSON.stringify(known)}`,
      )
    if (missing.length) delete fallbacks[path][face]
  }
  if (!Object.keys(fallbacks[path] ?? {}).length) delete fallbacks[path]
}
if (Object.keys(fallbacks).length) throw new Error('Stale font fallbacks: ' + Object.keys(fallbacks))
