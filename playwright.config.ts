import { defineConfig } from '@playwright/test'

const profile = process.env.DARWINDEX_E2E ?? 'application'
// Match legacy names only at the root. Nested suites belong to their directory.
const root = import.meta.dirname + '/tests/'
const wwwSpecs = [root + 'website.spec.ts', root + 'e2e/www/**/*.spec.ts']
const adminSpecs = [root + 'admin.spec.ts', root + 'admin-session.spec.ts', root + 'e2e/admin/**/*.spec.ts']
const servers = {
  www: { command: 'npm run start -w @darwindex/www -- --hostname 127.0.0.1 --port 3043', port: 3043 },
  api: { command: 'npm run start -w @darwindex/api', port: 56324, env: { CONTROLLED_DRAW_MS: '2200' } },
  h5: { command: 'npm run start -w @darwindex/h5 -- --hostname 127.0.0.1 --port 3000', port: 3000 },
  admin: { command: 'npm run start -w @darwindex/admin -- --hostname 127.0.0.1 --port 3048', port: 3048 },
}

export default defineConfig({
  testDir: './tests',
  testMatch: profile === 'www' ? wwwSpecs : profile === 'admin' ? adminSpecs : '*.spec.ts',
  testIgnore: profile === 'h5' ? adminSpecs : [],
  workers: 1,
  updateSnapshots: 'none',
  forbidOnly: !!process.env.CI,
  reporter: process.env.DARWINDEX_BROWSER_REPORT
    ? [['list'], ['json', { outputFile: process.env.DARWINDEX_BROWSER_REPORT }]]
    : 'list',
  timeout: 30000,
  use: {
    baseURL: 'http://127.0.0.1:3000',
    viewport: { width: 360, height: 740 },
    reducedMotion: 'reduce',
  },
  webServer: [
    ...(profile === 'admin' ? [] : [servers.www, servers.h5]),
    ...(profile === 'www' ? [] : [servers.api]),
    ...(profile === 'www' || profile === 'h5' ? [] : [servers.admin]),
  ],
})
