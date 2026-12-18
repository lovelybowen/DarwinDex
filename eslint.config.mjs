import tseslint from 'typescript-eslint'

const restrict = (...group) => [
  'error',
  { patterns: [{ group, message: 'Keep application boundaries explicit.' }] },
]
export default [
  {
    ignores: [
      '**/dist/**',
      '**/storybook-static/**',
      '**/.nitro/**',
      '**/.output/**',
      '**/.vercel/output/**',
      '**/.workflow/**',
      '**/.next/**',
      '**/*.d.ts',
      '**/database.types.ts',
    ],
  },
  ...tseslint.configs.recommended,
  {
    files: ['apps/h5/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': restrict(
        '**/api/**',
        '**/admin/**',
        '@darwindex/api',
        '@darwindex/admin',
        '**/contracts/observations*',
        'node:*',
        'aws4fetch',
        'sharp',
      ),
    },
  },
  {
    files: ['apps/api/**/*.{ts,tsx}', 'packages/**/*.{ts,tsx}'],
    ignores: ['packages/ui/**'],
    rules: {
      'no-restricted-imports': restrict(
        '**/apps/h5/**',
        '**/apps/admin/**',
        '@darwindex/h5',
        '@darwindex/admin',
        'react',
        'next',
      ),
    },
  },
  {
    files: ['packages/{jobs,ai}/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': restrict(
        '**/apps/**',
        'hono',
        'hono/*',
        '@hono/*',
        'workflow',
        'workflow/*',
        '@workflow/*',
        'react',
        'next',
      ),
    },
  },
]
