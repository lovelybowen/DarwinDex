import { spawnSync } from 'node:child_process'
import { readdirSync } from 'node:fs'
import { join } from 'node:path'

function discover(dir) {
  const files = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || ['node_modules', 'dist'].includes(entry.name)) continue
    const path = join(dir, entry.name)
    if (entry.isDirectory()) files.push(...discover(path))
    if (entry.isFile() && entry.name.endsWith('.test.ts')) files.push(path)
  }
  return files
}

const files = process.env.DARWINDEX_NODE_PART === 'node'
  ? ['tests/scans.test.ts']
  : ['tests', 'apps', 'packages'].flatMap(discover).sort()
if (!files.length) throw new Error('No Node tests discovered')
const options = ['--import', 'tsx', '--test']
const report = process.env.DARWINDEX_NODE_REPORT
if (report) {
  options.push('--test-reporter=tap', '--test-reporter-destination=stdout',
    '--test-reporter=./ci/node-cases.mjs', '--test-reporter-destination=' + report)
}
const result = spawnSync(process.execPath, [...options, ...process.argv.slice(2), ...files], {
  stdio: 'inherit',
  env: { ...process.env, CONTROLLED_DRAW_MS: '1' },
})
if (result.error) throw result.error
process.exitCode = result.status ?? 1
