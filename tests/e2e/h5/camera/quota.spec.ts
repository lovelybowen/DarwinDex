import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'
import { mock, scannerState } from '../../../fixtures/camera'
import { camera } from '../../../helpers/camera'

test('extra balance shows the total until the registered reset even while framing a shot', mock, async ({
  page,
}) => {
  await page.clock.install()
  await camera(page, 'live')
  let reads = 0
  await page.route('**/v1/player/scanner?*', (r) => {
    const extra = reads++ === 0
    return r.fulfill({
      json: scannerState({
        extraRemaining: extra ? 3 : 0,
        resetAt: new Date(Date.now() + (extra ? 60000 : 86400000)).toISOString(),
      }),
    })
  })
  await page.goto('/')
  await expect(page.getByText('8 SCANS', { exact: true })).toBeVisible()
  await page.clock.fastForward(65000)
  await expect(page.getByText('5/5')).toBeVisible()
  await expect(page.locator('video')).toBeVisible()
  expect(reads).toBe(2)
})

test('clearing the browser identity does not take over an active scan', mock, async ({ page }) => {
  await camera(page, 'live')
  const active = {
    id: randomUUID(),
    submissionId: randomUUID(),
    receivedAt: new Date().toISOString(),
    status: 'queued',
    remaining: 4,
    charged: 1,
  } as const
  let original: string | undefined
  let current: string | undefined
  await page.route('**/v1/player/scanner?*', (r) => {
    current = new URL(r.request().url()).searchParams.get('instanceId')!
    original ??= current
    return r.fulfill({
      json: scannerState({ dailyRemaining: 4, active: current === original ? active : null }),
    })
  })
  await page.route('**/' + active.id + '/photo?*', (r) => r.fulfill({ path: 'tests/fixtures/01D.png' }))
  await page.goto('/')
  await expect(page.getByRole('img', { name: 'Frozen photo' })).toBeVisible()
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const clear = indexedDB.deleteDatabase('darwindex.browser')
        clear.onsuccess = () => resolve()
        clear.onerror = () => reject(clear.error)
      }),
  )
  await page.reload()
  await expect(page.locator('video')).toBeVisible()
  await expect(page.getByText('4/5')).toBeVisible()
  expect(current).not.toBe(original)
})

for (const [restriction, heading] of [
  ['exhausted', 'All scans used'],
  ['paused', 'Scanning paused'],
  ['budget', 'Daily capacity reached'],
] as const)
  test('no camera for ' + restriction + ', with the correct personal balance', mock, async ({ page }) => {
    await camera(page, 'live')
    const empty = restriction === 'exhausted'
    await page.route('**/v1/player/scanner?*', (r) =>
      r.fulfill({
        json: scannerState({
          dailyRemaining: 0,
          extraRemaining: empty ? 0 : 2,
          used: empty ? 8 : 6,
          restriction,
        }),
      }),
    )
    await page.goto('/')
    await expect(page.getByRole('heading', { name: heading })).toBeVisible()
    await expect(page.getByText(empty ? '0/5' : '2 SCANS', { exact: true }).first()).toBeVisible()
    if (empty) await expect(page.getByText('8', { exact: true })).toBeVisible()
    await expect(page.locator('html')).not.toHaveAttribute('data-request')
    await expect(page.getByRole('button', { name: 'DEX' })).toBeEnabled()
    await expect(page.getByRole('button', { name: 'PROFILE' })).toBeEnabled()
  })

test('budget restriction is rechecked at UTC midnight before the next personal reset', mock, async ({
  page,
}) => {
  await page.clock.install()
  await camera(page, 'live')
  let reads = 0
  await page.route('**/v1/player/scanner?*', (r) =>
    r.fulfill({
      json: scannerState({
        dailyRemaining: 4,
        used: 1,
        active: null,
        restriction: reads++ === 0 ? 'budget' : null,
        serverTime: '2026-10-01T23:59:00Z',
        resetAt: '2026-10-02T15:00:00Z',
      }),
    }),
  )
  await page.goto('/')
  await expect(page.getByText('Daily capacity reached')).toBeVisible()
  await page.clock.fastForward(61000)
  await expect(page.locator('video')).toBeVisible()
  await expect(page.getByText('4/5')).toBeVisible()
  expect(reads).toBe(2)
})

test('three-digit scan totals keep their unit on a narrow screen at 125%', mock, async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await camera(page, 'live')
  await page.route('**/v1/player/scanner?*', (r) =>
    r.fulfill({ json: scannerState({ extraRemaining: 95 }) }),
  )
  await page.goto('/')
  const value = page.getByText('100 SCANS', { exact: true })
  await expect(value).toBeVisible()
  await page.evaluate(async () => {
    document.documentElement.style.fontSize = '125%'
    await document.fonts.ready
  })
  expect(
    await value.evaluate(
      (el) =>
        el.clientHeight <= Math.ceil(parseFloat(getComputedStyle(el).lineHeight)) &&
        el.scrollWidth <= el.parentElement!.clientWidth,
    ),
  ).toBe(true)
})

test(
  'an open camera and profile pick up daily grants without restarting the stream',
  mock,
  async ({ page }) => {
    await page.clock.install()
    await camera(page, 'live')
    const initial = scannerState({})
    await page.route('**/v1/player/scanner?*', (r) => r.fulfill({ json: initial }))
    let dailyRemaining = 5
    await page.route('**/v1/player/scan-balance', (r) =>
      r.fulfill({ json: scannerState({ ...initial, dailyRemaining, extraRemaining: 3 }) }),
    )
    await page.goto('/')
    await expect(page.getByText('5/5')).toBeVisible()
    await expect(page.locator('video')).toBeVisible()
    await page.clock.fastForward(4500)
    await expect(page.getByText('8 SCANS')).toBeVisible()
    dailyRemaining = 4
    await page.clock.fastForward(4500)
    await expect(page.getByText('7 SCANS')).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.dataset.released)).toBeUndefined()
    const { summary } = await import('../../../fixtures/growth')
    await page.route('**/v1/player/growth', (r) =>
      r.fulfill({ json: { ...summary, ...initial, dailyRemaining } }),
    )
    await page.getByRole('button', { name: 'PROFILE', exact: true }).click()
    await expect(page.getByText('4 / 5 left')).toBeVisible()
    await page.clock.fastForward(4500)
    await expect(page.getByText('7 left')).toBeVisible()
    await expect(page.getByText('Daily scans left')).toContainText('4 / 5')
    await expect(page.getByText('Extra scans left')).toContainText('3')
    await expect(page.getByText('Daily reset in')).toBeVisible()
  },
)
