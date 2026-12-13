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
    { command: 'node apps/api/dist/apps/api/src/server.js', port: 56324 },
    { command: 'npm run start -w @darwindex/h5 -- --hostname 127.0.0.1 --port 3000', port: 3000 },
  ],
})
