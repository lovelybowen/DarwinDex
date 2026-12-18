import { readFileSync } from 'node:fs'
import { relative } from 'node:path'
import ts from 'typescript'
import { imports, resolver } from './dependencies.mjs'

function business(file) {
  return file.match(/^apps\/[^/]+\/(?:app\/_features|src\/modules)\/[^/]+/)?.[0]
}

const frontendShared = /^apps\/[^/]+\/app\/_(?:ui|hooks|lib)\//
const backendShared = /^apps\/api\/src\/(?:shared|infrastructure|middleware)\//

function boundary(from, to, name, exported) {
  const owner = from.split('/').slice(0, 2).join('/')
  if (to.startsWith('apps/') && !to.startsWith(owner + '/') && !from.startsWith('tools/'))
    return 'cross-app'
  if (/^@darwindex\/(api|admin|h5|www)(\/|$)/.test(name)) return 'cross-app'
  if (/^(?:tools|ci|tests)\//.test(to) && !from.startsWith('tools/')) return 'development-only'
  // During migration flat page code and CSS still own business behaviour.
  if (frontendShared.test(from)) {
    if (to.startsWith(owner + '/app/') && !frontendShared.test(to) && /\.(?:[cm]?[jt]sx?|css)$/.test(to))
      return 'shared-business'
    if (/^@darwindex\/(?:contracts|jobs|ai)(?:\/|$)/.test(name)) return 'shared-business'
  }
  if (name.startsWith('@darwindex/contracts/') && owner.startsWith('apps/') && owner !== 'apps/api') {
    const allowed = { 'apps/admin': 'admin', 'apps/h5': 'player' }
    if (name !== '@darwindex/contracts/' + allowed[owner]) return 'contract-audience'
  }
  if (to.startsWith('packages/') && !to.startsWith(owner + '/')) {
    if (!exported) return 'package-export'
    if (owner === 'packages/ui' && !to.startsWith('packages/design/')) return 'shared-business'
  }
  if (to.startsWith('@darwindex/')) return 'package-export'
  const entry = business(to)
  if (entry && entry !== business(from)) {
    if (backendShared.test(from)) return 'shared-business'
    if (!/^\/index\.tsx?$/.test(to.slice(entry.length))) return 'business-internal'
  }
}

function reaches(graph, start, end) {
  const seen = new Set([start])
  for (const node of seen) {
    if (node === end) return true
    for (const next of graph.get(node) ?? []) seen.add(next)
  }
  return false
}

function addEdge(graph, from, to) {
  if (!graph.has(from)) graph.set(from, new Set())
  graph.get(from).add(to)
}

function checkGraph(graph, violations) {
  const modules = new Map()
  const crossModule = []
  const tasks = new Set()
  for (const [from, targets] of graph) {
    if (/^packages\/(jobs|ai)\//.test(from)) tasks.add(from)
    for (const to of targets) {
      if (reaches(graph, to, from)) violations.add(['cycle', from, to].join(' '))
      const source = business(from)
      const target = business(to)
      if (source && target && source !== target) {
        addEdge(modules, source, target)
        crossModule.push({ from, to, source, target })
      }
    }
  }
  // Two modules can depend on one another without a cycle between individual files.
  for (const { from, to, source, target } of crossModule) {
    if (reaches(modules, target, source)) violations.add(['cycle', from, to].join(' '))
  }
  for (const from of tasks) {
    for (const to of graph.get(from) ?? []) {
      if (/^(?:@?hono|@?workflow|(?:node:)?(?:https?|http2))(?:\/|$)/.test(to))
        violations.add(['task-runtime', from, to].join(' '))
      if (graph.has(to)) tasks.add(to)
    }
  }
}

function lineLimit(file, text) {
  if (
    file === 'packages/design/tokens.css' ||
    file.endsWith('/database.types.ts') ||
    /\.(?:d|generated|data)\.[cm]?[jt]sx?$|\/(?:generated|migrations)\//.test(file)
  )
    return
  if (/\.(?:test|spec)\.[cm]?[jt]sx?$/.test(file)) return 500
  if (file.endsWith('.css')) return 400
  if (
    /\/(?:_?hooks\/|use[A-Z-])/.test(file) ||
    (/export (?:function|const) use[A-Z]/.test(text) &&
      !/export (?:default )?(?:function|const) [A-Z]/.test(text))
  )
    return 150
  if (/\.[jt]sx$/.test(file) || /^(?:apps\/api\/src|packages\/(jobs|ai))\//.test(file)) return 300
}

export function inspect(root) {
  const resolve = resolver(root)
  const warnings = []
  const graph = new Map()
  const violations = new Set()
  const files = ts.sys.readDirectory(
    root,
    ['.ts', '.tsx', '.js', '.jsx', '.mjs', '.mts', '.cts', '.cjs', '.css'],
    [
      'node_modules',
      'dist',
      '.next',
      '.nitro',
      '.output',
      '.workflow',
      '.vercel',
      'storybook-static',
    ].map((dir) => '**/' + dir + '/**'),
    ['apps/**/*', 'packages/**/*', 'tools/**/*', 'tools/**/.storybook/**/*', 'tests/**/*'],
  )
  for (const path of files) {
    const from = relative(root, path)
    const text = readFileSync(path, 'utf8')
    const limit = lineLimit(from, text)
    const count = text.split('\n').length - Number(text.endsWith('\n'))
    if (limit && count > limit) warnings.push(from + ' ' + count + '/' + limit)
    if (from.startsWith('tests/')) continue
    for (const [name, condition] of imports(from, text)) {
      const to = resolve(from, name, condition) ?? name
      addEdge(graph, from, to)
      const rule = boundary(from, to, name, resolve.exported(from, to, name, condition))
      if (rule) violations.add([rule, from, to].join(' '))
    }
  }
  checkGraph(graph, violations)
  return { warnings: warnings.sort(), violations: [...violations].sort() }
}
