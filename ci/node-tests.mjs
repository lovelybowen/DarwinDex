import { execFileSync, spawnSync } from 'node:child_process'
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

const part = process.env.DARWINDEX_NODE_PART
let files = ['tests', 'apps', 'packages'].flatMap(discover).sort()
if (part) {
  if (!['data', 'node'].includes(part)) throw new Error('Invalid Node partition')
  const paths = execFileSync('python3', ['ci/inventory.py', '--node-files'], { encoding: 'utf8' })
  const nodeFiles = new Set(JSON.parse(paths))
  files = files.filter((file) => nodeFiles.has(file) === (part === 'node'))
}
if (!files.length) throw new Error('No Node tests discovered')
const player = []
const parallel = []
for (const file of files) {
  if (file === 'tests/api/player/login.test.ts' ||
      /^tests\/api\/(collection|dex|growth|location|profile|scans)\//.test(file)) {
    player.push(file)
  } else parallel.push(file)
}
if (player.length) parallel.push('ci/player-tests.mjs')
const options = ['--import', 'tsx', '--test']
const report = process.env.DARWINDEX_NODE_REPORT
if (report) {
  options.push('--test-reporter=tap', '--test-reporter-destination=stdout',
    '--test-reporter=./ci/node-cases.mjs', '--test-reporter-destination=' + report)
}
const result = spawnSync(process.execPath, [...options, ...process.argv.slice(2), ...parallel], {
  stdio: 'inherit',
  env: { ...process.env, CONTROLLED_DRAW_MS: '1', DARWINDEX_PLAYER_TESTS: JSON.stringify(player) },
})
if (result.error) throw result.error
process.exitCode = result.status ?? 1
