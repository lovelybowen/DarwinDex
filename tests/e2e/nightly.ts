import { expect, test, type Page } from '@playwright/test'
import { appendFileSync, readFileSync } from 'node:fs'
import { checkEntry } from '../helpers/entry'

const urls = {
  W101: 'http://127.0.0.1:3043/',
  H101: 'http://127.0.0.1:3000/',
  A101: 'http://127.0.0.1:3048/',
}

for (const screen of ['W101', 'H101', 'A101'] as const) {
  for (const locale of ['en-US', 'zh-CN']) {
    test.describe(`${screen} ${locale}`, () => {
      test.use({ locale, baseURL: urls[screen], hasTouch: screen !== 'A101' })
      test('entry layout and translation', async ({ page }, info) => {
        await checkEntry(page, info, screen, locale === 'zh-CN')
      })
    })
  }
}

const limits = { LCP: 2500, INP: 200, CLS: 0.1 }
type Metrics = typeof limits
declare global {
  interface Window {
    measured: Partial<Metrics>
  }
}

async function sample(page: Page, screen: 'W101' | 'H101') {
  const library = readFileSync('ci/metrics/node_modules/web-vitals/dist/web-vitals.iife.js', 'utf8')
  await page.addInitScript({
    content: `${library}
      window.measured = {};
      for (const key of ['LCP', 'INP', 'CLS']) {
        webVitals['on' + key](metric => window.measured[key] = metric.value,
          { reportAllChanges: true, durationThreshold: 16 });
      }`,
  })
  if (screen === 'H101') {
    await page.route('**/v1/player/session', (route) =>
      route.fulfill({ status: 401, json: { code: 'unauthorized' } }),
    )
  }
  await page.goto(urls[screen])
  await page.evaluate(() => document.fonts.ready)
  await page.waitForFunction(() => window.measured.LCP !== undefined, undefined, { timeout: 8000 })
  if (screen === 'W101') {
    await page.getByRole('button', { name: 'Navigation menu' }).click()
    await expect(page.getByRole('link', { name: 'How It Works' })).toBeVisible()
  } else {
    await page.getByRole('checkbox').check()
    await expect(page.getByRole('checkbox')).toBeChecked()
  }
  await page.waitForFunction(
    () => window.measured.INP !== undefined && window.measured.CLS !== undefined,
    undefined,
    { timeout: 5000 },
  )
  return page.evaluate(() => window.measured)
}

for (const screen of ['W101', 'H101'] as const) {
  test(`${screen} performance budget`, async ({ browser }) => {
    const summary = process.env.GITHUB_STEP_SUMMARY
    if (summary) {
      appendFileSync(
        summary,
        `### ${screen} · Chromium ${browser.version()} · en-US · 390 × 884

Local synthetic samples, reduced motion. LCP and INP in ms, CLS unitless.

`,
      )
    }
    const samples = []
    for (let i = 0; i < 3; i++) {
      const page = await browser.newPage({
        viewport: { width: 390, height: 884 },
        hasTouch: true,
        reducedMotion: 'reduce',
        locale: 'en-US',
      })
      try {
        samples.push(await sample(page, screen))
      } finally {
        await page.close()
      }
    }
    for (const key of Object.keys(limits) as (keyof Metrics)[]) {
      const values = samples.map((row) => Number(row[key])).sort((a, b) => a - b)
      const display = values.map((value) => Number(value.toFixed(5)))
      const text = `${screen} ${key} · ${display.join(', ')} (median ${display[1]}, budget ${limits[key]})`
      console.log(text)
      if (summary) appendFileSync(summary, '- ' + text + '\n')
      expect(values.every((value) => Number.isFinite(value) && value >= 0)).toBe(true)
      expect.soft(values[1], text).toBeLessThanOrEqual(limits[key])
    }
  })
}
