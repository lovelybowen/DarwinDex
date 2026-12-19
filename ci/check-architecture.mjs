import { readFileSync } from 'node:fs'
import { isDeepStrictEqual } from 'node:util'
import { inspect } from './architecture.mjs'

const exceptions = JSON.parse(readFileSync('ci/architecture-exceptions.json', 'utf8'))
if (!isDeepStrictEqual(exceptions, {})) {
  console.error('Architecture exceptions must be empty')
  process.exitCode = 1
}

const { violations, warnings } = inspect(process.cwd())
for (const edge of violations) console.error('forbidden dependency:', edge)
if (violations.length) process.exitCode = 1
for (const warning of warnings) console.warn('Review size:', warning)
console.log('Architecture:', violations.length, 'violations,', warnings.length, 'size warnings')
