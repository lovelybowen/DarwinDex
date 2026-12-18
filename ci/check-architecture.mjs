import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { inspect } from './architecture.mjs'

const file = 'ci/architecture-exceptions.json'
const exceptions = JSON.parse(readFileSync(file, 'utf8'))
const base = process.env.BASE_SHA
// The adoption PR has no ledger on master. Keep the empty file after the last removal.
const previous =
  base && execFileSync('git', ['ls-tree', base, '--', file]).length
    ? JSON.parse(execFileSync('git', ['show', base + ':' + file], { encoding: 'utf8' }))
    : exceptions

function reject(reason, edge) {
  console.error(reason, edge)
  process.exitCode = 1
}

const { violations, warnings } = inspect(process.cwd())
for (const edge of violations) {
  if (!Object.hasOwn(exceptions, edge)) reject('forbidden dependency:', edge)
}
for (const [edge, task] of Object.entries(exceptions)) {
  if (!/^#[1-9]\d*$/.test(task)) reject('missing task:', edge)
  if (!Object.hasOwn(previous, edge)) reject('new exception:', edge)
  if (!violations.includes(edge)) reject('stale exception:', edge)
}
for (const warning of warnings) console.warn('Review size:', warning)
console.log(
  'Architecture:',
  Object.keys(exceptions).length,
  'registered exceptions,',
  warnings.length,
  'size warnings',
)
