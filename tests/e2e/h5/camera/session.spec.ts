import { expect, test } from '@playwright/test'
import { mock } from '../../../fixtures/camera'
import { camera } from '../../../helpers/camera'

test('a second open tab switches its live view to the accepted scan, without uploading', mock, async ({
  page,
  context,
}) => {
  const other = await context.newPage()
  let accepted = false
  let uploads = 0
  for (const tab of [page, other]) {
    await camera(tab, 'live')
    await tab.route('**/v1/player/scanner?*', (r) =>
      r.fulfill({
        json: {
          allowance: 5,
          remaining: accepted ? 4 : 5,
          active: accepted ? { id: 'active' } : null,
          restriction: null,
        },
      }),
    )
    await tab.route('**/v1/player/uploads', (r) =>
      r.fulfill({ json: { putUrl: 'http://127.0.0.1:3000/photo' } }),
    )
    await tab.route('**/photo', (r) => {
      uploads++
      return r.fulfill({ status: 200 })
    })
    await tab.route('**/v1/player/observations', (r) => {
      accepted = true
      return r.fulfill({ json: { id: 'active' } })
    })
    await tab.route('**/active/photo?*', (r) => r.fulfill({ path: 'tests/fixtures/01D.png' }))
    await tab.goto('/')
    await expect(tab.locator('video')).toBeVisible()
  }
  await page.getByRole('button', { name: 'SCAN', exact: true }).click()
  await expect(other.getByRole('img', { name: 'Frozen photo' })).toBeVisible()
  await expect(other.locator('video')).toHaveCount(0)
  expect(uploads).toBe(1)
})

test('without broadcast, a hidden scan must not reappear after the account changes', mock, async ({
  page,
}) => {
  await page.addInitScript(() => {
    Reflect.deleteProperty(window, 'BroadcastChannel')
  })
  await camera(page, 'live')
  let changed = false
  await page.route('**/v1/player/scanner?*', (r) =>
    changed
      ? r.fulfill({ status: 403, json: { code: 'forbidden', retryable: false } })
      : r.fulfill({ json: { active: { id: 'active' }, remaining: 4, restriction: null } }),
  )
  await page.route('**/active/photo?*', (r) => r.fulfill({ path: 'tests/fixtures/01D.png' }))
  await page.goto('/')
  const image = page.getByRole('img', { name: 'Frozen photo' })
  await expect(image).toBeVisible()
  const hide = (hidden: boolean) =>
    page.evaluate((hidden) => {
      Object.defineProperty(document, 'hidden', { value: hidden, configurable: true })
      document.dispatchEvent(new Event('visibilitychange'))
    }, hidden)
  await hide(true)
  await expect(image).toHaveCount(0)
  changed = true
  await hide(false)
  await expect(page.getByLabel('Email', { exact: true })).toBeVisible()
  await expect(image).toHaveCount(0)
})

test('simultaneous first visits share a single browser ID without Web Locks', mock, async ({
  page,
  context,
}) => {
  const tabs = [page, await context.newPage()]
  const ids = new Set<string>()
  for (const tab of tabs) {
    await camera(tab, 'live')
    await tab.addInitScript(() => Object.defineProperty(navigator, 'locks', { value: undefined }))
    tab.on('request', (r) => {
      const url = new URL(r.url())
      if (url.pathname === '/v1/player/scanner') ids.add(url.searchParams.get('instanceId')!)
    })
  }
  await Promise.all(
    tabs.map(async (tab) => {
      await tab.goto('/')
      await expect(tab.locator('video')).toBeVisible()
    }),
  )
  expect([...ids]).toEqual([expect.stringMatching(/^[a-f0-9-]{36}$/)])
})
