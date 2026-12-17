import { defineConfig } from '@playwright/test'

// Reuse the three production builds. Entry requests are intercepted in the tests.
export default defineConfig({
  testDir: '../../tests',
  testMatch: 'nightly.ts',
  forbidOnly: true,
  workers: 1,
  reporter: 'list',
  use: { viewport: { width: 390, height: 884 }, reducedMotion: 'reduce', locale: 'en-US' },
  projects: [
    { name: 'firefox', use: { browserName: 'firefox' }, grep: /entry/ },
    { name: 'webkit', use: { browserName: 'webkit' }, grep: /entry/ },
    { name: 'performance', use: { browserName: 'chromium' }, grep: /budget/ },
  ],
  webServer: [
    ['www', 3043],
    ['h5', 3000],
    ['admin', 3048],
  ].map(([app, port]) => ({
    cwd: '../..',
    command: `npm run start -w @darwindex/${app} -- --hostname 127.0.0.1 --port ${port}`,
    port: Number(port),
  })),
})
