import { defineConfig } from '@playwright/test'

const profile = process.env.DARWINDEX_E2E ?? 'application'
// Match legacy names only at the root. Nested suites belong to their directory.
const root = import.meta.dirname + '/tests/'
const cameraSpec = root + 'camera.spec.ts'
const wwwSpecs = [root + 'website.spec.ts', root + 'e2e/www/**/*.spec.ts']
const adminSpecs = [
  root + 'admin.spec.ts',
  root + 'admin-session.spec.ts',
  root + 'e2e/admin/**/*.spec.ts',
]
const servers = {
  www: { command: 'npm run start -w @darwindex/www -- --hostname 127.0.0.1 --port 3043', port: 3043 },
  api: { command: 'npm run start -w @darwindex/api', port: 56324, env: { CONTROLLED_DRAW_MS: '2200' } },
  h5: { command: 'npm run start -w @darwindex/h5 -- --hostname 127.0.0.1 --port 3000', port: 3000 },
  admin: {
    command: 'npm run start -w @darwindex/admin -- --hostname 127.0.0.1 --port 3048',
    port: 3048,
  },
}

// Keep broad discovery for the complement so new files cannot disappear between jobs.
const suites: Record<string, { testMatch?: string[]; testIgnore?: string[] }> = {
  www: { testMatch: wwwSpecs },
  admin: { testMatch: adminSpecs },
  camera: { testMatch: [cameraSpec] },
  player: { testIgnore: [...adminSpecs, cameraSpec] },
  h5: { testIgnore: adminSpecs },
}

export default defineConfig({
  testDir: './tests',
  testMatch: '*.spec.ts',
  ...suites[profile],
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
    ...(['admin', 'camera'].includes(profile) ? [] : [servers.www]),
    ...(profile === 'admin' ? [] : [servers.h5]),
    ...(profile === 'www' ? [] : [servers.api]),
    ...(['admin', 'application'].includes(profile) ? [servers.admin] : []),
  ],
})
