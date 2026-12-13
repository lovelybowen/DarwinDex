import tseslint from 'typescript-eslint'

const restrict = (...group) => [
  'error',
  { patterns: [{ group, message: 'Keep application boundaries explicit.' }] },
]
export default [
  { ignores: ['**/dist/**', '**/.next/**', '**/*.d.ts', '**/database.types.ts'] },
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
    files: ['apps/api/**/*.ts', 'packages/**/*.ts'],
    rules: {
      'no-restricted-imports': restrict(
        '**/h5/**',
        '**/admin/**',
        '@darwindex/h5',
        '@darwindex/admin',
        'react',
        'next',
      ),
    },
  },
]
