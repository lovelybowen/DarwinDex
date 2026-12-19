import { readFile, writeFile } from 'node:fs/promises'
import { parse } from 'yaml'

const design = parse((await readFile('DESIGN.md', 'utf8')).split('---')[1]!)
const vars: string[] = []
for (const section of ['colors', 'spacing', 'rounded']) {
  for (const [key, value] of Object.entries(design[section]))
    vars.push('  --' + key + ': ' + value + ';')
}
for (const [name, style] of Object.entries<{ fontSize: string; lineHeight: number; fontFamily: string }>(
  design.typography,
)) {
  vars.push(
    '  --' +
      name +
      ': ' +
      style.fontSize +
      '/' +
      style.lineHeight +
      (style.fontFamily === 'system-ui'
        ? ' system-ui, sans-serif;'
        : ' "' + style.fontFamily + '", monospace;'),
  )
}
await writeFile(
  'packages/design/tokens.css',
  '/* Generated from DESIGN.md */\n:root {\n' + vars.join('\n') + '\n}\n',
)
