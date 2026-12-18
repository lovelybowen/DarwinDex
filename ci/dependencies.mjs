import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import enhancedResolve from 'enhanced-resolve'
import postcss from 'postcss'
import parseValue from 'postcss-value-parser'
import ts from 'typescript'

export function imports(file, text) {
  if (file.endsWith('.css')) {
    const names = new Set()
    const css = postcss.parse(text, { from: file })
    function urls(value) {
      const parsed = parseValue(value)
      parsed.walk((node) => {
        if (node.type !== 'function') return
        if (/^(?:-webkit-)?image-set$/i.test(node.value)) {
          for (const entry of node.nodes) if (entry.type === 'string') names.add(entry.value)
        }
        if (node.value.toLowerCase() === 'url') {
          const path = node.nodes[0]?.value
          if (path && !/^(?:[a-z]+:|\/|#)/i.test(path)) names.add(path)
        }
      })
      return parsed.nodes
    }
    css.walkAtRules(/^import$/i, ({ params }) => {
      const [first] = urls(params)
      if (first?.type === 'string') names.add(first.value)
    })
    css.walkDecls(({ prop, value }) => {
      const last = urls(value).at(-1)
      if (prop === 'composes' && last?.type === 'string') names.add(last.value)
    })
    return Array.from(names, (name) => [name, 'import'])
  }

  const references = []
  function visit(node) {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
      const clause = ts.isImportDeclaration(node) ? node.importClause : node
      const elements = clause?.namedBindings?.elements ?? clause?.exportClause?.elements
      const types =
        clause?.isTypeOnly ||
        (!clause?.name && elements?.length && elements.every((item) => item.isTypeOnly))
      add(node.moduleSpecifier, types ? 'types' : 'import')
    }
    if (ts.isExternalModuleReference(node)) add(node.expression, 'require')
    if (ts.isImportTypeNode(node)) add(node.argument.literal, 'types')
    if (ts.isCallExpression(node)) {
      if (node.expression.kind === ts.SyntaxKind.ImportKeyword) add(node.arguments[0])
      if (node.expression.text === 'require') add(node.arguments[0], 'require')
    }
    if (ts.isNewExpression(node) && node.expression.text === 'URL') add(node.arguments?.[0])
    ts.forEachChild(node, visit)
  }
  function add(node, condition = 'import') {
    while (
      node &&
      (ts.isParenthesizedExpression(node) ||
        ts.isAsExpression(node) ||
        ts.isTypeAssertionExpression(node) ||
        ts.isSatisfiesExpression(node))
    )
      node = node.expression
    if (node && ts.isStringLiteralLike(node)) references.push([node.text, condition])
  }
  visit(ts.createSourceFile(file, text, ts.ScriptTarget.Latest))
  return references
}

export function resolver(root) {
  const byConfig = new Map()
  function lookup(file, specifier, condition, usePaths = true) {
    const dir = dirname(join(root, file))
    const config = usePaths && ts.findConfigFile(dir, existsSync)
    const key = condition + ':' + config
    if (!byConfig.has(key)) {
      byConfig.set(
        key,
        enhancedResolve.create.sync({
          tsconfig: config,
          conditionNames:
            condition === 'types' ? ['types', 'import', 'default'] : [condition, 'default'],
          extensions: ['.ts', '.tsx', '.js', '.jsx', '.mjs', '.css', '.d.ts'],
          extensionAlias: {
            '.js': ['.ts', '.tsx', '.js'],
            '.mjs': ['.mts', '.mjs'],
            '.cjs': ['.cts', '.cjs'],
          },
        }),
      )
    }
    const name = specifier.replace(/(?<=.)[?#].*$/, '')
    if (file.endsWith('.css') && existsSync(resolve(dir, name)))
      return relative(root, resolve(dir, name))
    try {
      const path = byConfig.get(key)(dir, name)
      if (path && !path.includes('/node_modules/')) return relative(root, path)
    } catch (error) {
      if (!error.message.startsWith("Can't resolve") && !error.message.includes('not exported'))
        throw error
      if (name.startsWith('.')) return relative(root, resolve(dir, name))
    }
  }

  // A paths alias must not manufacture an export that the package does not publish.
  lookup.exported = (from, to, name, condition) => {
    if (!to.startsWith('packages/') || !name.startsWith('@darwindex/')) return false
    const manifest = join(root, ...to.split('/').slice(0, 2), 'package.json')
    return (
      existsSync(manifest) &&
      !!JSON.parse(readFileSync(manifest, 'utf8')).exports &&
      lookup(from, name, condition, false) === to
    )
  }
  return lookup
}
