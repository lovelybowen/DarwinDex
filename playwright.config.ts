import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './tests',
  testMatch: '*.spec.ts',
  workers: 1,
  timeout: 30000,
  use: {
    baseURL: 'http://127.0.0.1:3000',
    viewport: { width: 360, height: 740 },
    reducedMotion: 'reduce',
  },
  webServer: [
    { command: 'npm run start -w @darwindex/www -- --hostname 127.0.0.1 --port 3043', port: 3043 },
    { command: 'npm run start -w @darwindex/api', port: 56324, env: { CONTROLLED_DRAW_MS: '2200' } },
    { command: 'npm run start -w @darwindex/h5 -- --hostname 127.0.0.1 --port 3000', port: 3000 },
    { command: 'npm run start -w @darwindex/admin -- --hostname 127.0.0.1 --port 3048', port: 3048 },
  ],
})
