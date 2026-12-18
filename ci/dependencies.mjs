import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import enhancedResolve from 'enhanced-resolve'
import postcss from 'postcss'
import parseValue from 'postcss-value-parser'
import ts from 'typescript'

export function imports(file, text) {
  const names = new Set()
  if (file.endsWith('.css')) {
    const css = postcss.parse(text, { from: file })
    function urls(value) {
      const parsed = parseValue(value)
      parsed.walk((node) => {
        if (node.type === 'function' && node.value.toLowerCase() === 'url') {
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
    return names
  }

  function visit(node) {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) add(node.moduleSpecifier)
    if (ts.isExternalModuleReference(node)) add(node.expression)
    if (ts.isImportTypeNode(node)) add(node.argument.literal)
    if (
      ts.isCallExpression(node) &&
      (node.expression.kind === ts.SyntaxKind.ImportKeyword || node.expression.text === 'require')
    ) {
      add(node.arguments[0])
    }
    if (ts.isNewExpression(node) && node.expression.text === 'URL') add(node.arguments?.[0])
    ts.forEachChild(node, visit)
  }
  function add(node) {
    if (node && ts.isStringLiteralLike(node)) names.add(node.text)
  }
  visit(ts.createSourceFile(file, text, ts.ScriptTarget.Latest))
  return names
}

export function resolver(root) {
  const byConfig = new Map()
  function lookup(file, specifier, usePaths = true) {
    const dir = dirname(join(root, file))
    const config = usePaths && ts.findConfigFile(dir, existsSync)
    if (!byConfig.has(config)) {
      byConfig.set(
        config,
        enhancedResolve.create.sync({
          tsconfig: config,
          conditionNames: ['types', 'import', 'default'],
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
      const path = byConfig.get(config)(dir, name)
      if (path && !path.includes('/node_modules/')) return relative(root, path)
    } catch (error) {
      if (!error.message.startsWith("Can't resolve") && !error.message.includes('not exported'))
        throw error
      if (name.startsWith('.')) return relative(root, resolve(dir, name))
    }
  }

  // A paths alias must not manufacture an export that the package does not publish.
  lookup.exported = (from, to, name) => {
    if (!to.startsWith('packages/') || !name.startsWith('@darwindex/')) return false
    const manifest = join(root, ...to.split('/').slice(0, 2), 'package.json')
    return (
      existsSync(manifest) &&
      !!JSON.parse(readFileSync(manifest, 'utf8')).exports &&
      lookup(from, name, false) === to
    )
  }
  return lookup
}
