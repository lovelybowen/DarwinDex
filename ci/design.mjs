import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import opentype from 'opentype.js'
import { parse } from 'yaml'

const design = parse(readFileSync('DESIGN.md', 'utf8').split('---')[1])
for (const component of Object.values(design.components)) {
  for (const value of Object.values(component)) {
    const ref = /^\{(\w+)\.([\w-]+)\}$/.exec(value)
    if (ref && !design[ref[1]]?.[ref[2]]) throw new Error('Unknown design token ' + value)
  }
}

const root = 'apps/h5/app'
const chinese = opentype.loadSync(join(root, 'FieldPixel.otf'))
for (const file of readdirSync(root, { recursive: true })) {
  const path = join(root, file)
  if (/\.css$/.test(file)) {
    const css = readFileSync(path, 'utf8').replace(/@font-face\s*\{[^}]*\}/g, '')
    if (/#([0-9a-f]{3,8})\b|(?:rgb|hsl)a?\(|font-family:|\bfont:\s*(?!\s|var\(|inherit)/i.test(css)) {
      throw new Error('Use DESIGN.md colors and typography in ' + file)
    }
  }
  if (/\.tsx$/.test(file)) {
    for (const char of readFileSync(path, 'utf8').match(/\p{Script=Han}/gu) ?? []) {
      if (!chinese.charToGlyphIndex(char)) throw new Error('FieldPixel is missing ' + char)
    }
  }
}
