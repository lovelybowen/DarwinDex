import { expect, test } from '@playwright/test'
import { mock } from '../../../fixtures/camera'
import { camera, pendingCard } from '../../../helpers/camera'
import { point, range, checkMap } from '../../../helpers/map'

for (const mode of ['unavailable', 'timeout', 'stale', 'late'] as const)
  test('optional discovery fix never blocks SCAN when ' + mode, mock, async ({ page }) => {
    await camera(page, 'live')
    await page.addInitScript((mode) => {
      if (mode === 'unavailable') Object.defineProperty(navigator, 'geolocation', { value: undefined })
      else
        navigator.geolocation.getCurrentPosition = (success, error) => {
          const coords = { latitude: 37.1, longitude: -120.1 }
          if (mode === 'timeout') error?.({ code: 3 } as GeolocationPositionError)
          else if (mode === 'stale')
            success({ coords, timestamp: Date.now() - 10000 } as GeolocationPosition)
          else
            window.addEventListener('late', () =>
              success({ coords, timestamp: Date.now() } as GeolocationPosition),
            )
        }
    }, mode)
    await page.route('**/v1/player/uploads', (r) =>
      r.fulfill({ json: { putUrl: new URL('/fixture-upload', page.url()).href } }),
    )
    await page.route('**/fixture-upload', (r) => r.fulfill({ status: 200 }))
    await page.route('**/v1/player/observations', (r) =>
      r.fulfill({ status: 422, json: { code: 'invalid_upload', retryable: false } }),
    )
    await page.goto('/')
    await expect(page.getByText(/Location is optional/)).toBeVisible()
    const request = page.waitForRequest('**/v1/player/observations')
    await page.getByRole('button', { name: 'SCAN', exact: true }).click()
    expect((await request).postDataJSON()).not.toHaveProperty('discovery')
    await page.evaluate(() => window.dispatchEvent(new Event('late')))
    await expect(page.getByText(/Photo not submitted/)).toBeVisible()
    expect(await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]))).not.toContain(
      '37.1',
    )
  })

test('pending map layers stay private and an open map survives automatic collection', mock, async ({
  page,
}) => {
  const sent: string[] = []
  page.on('request', (r) => sent.push(r.url() + (r.postData() ?? '')))
  let lookups = 0
  const { cardId, writes } = await pendingCard(page, false, undefined, { range, discovery: point })
  const open = page.getByRole('button', { name: 'Enlarge map' })
  const panel = page.getByRole('dialog', { name: 'MAP' })
  await page.route('**/v1/player/cards/' + cardId + '?*', (r) => {
    lookups++
    return r.fulfill({
      json: {
        id: cardId,
        status: 'collected',
        original: false,
        currentCopies: 2,
        receipt: { copies: 1, method: 'automatic' },
      },
    })
  })
  await open.click()
  await expect(panel).toContainText('Found by Scout · Dec 15, 2026')
  await expect(panel).not.toContainText('Collected')
  await expect(panel).toContainText('Singapore')
  const offset = () =>
    page
      .locator('main')
      .first()
      .locator(':scope > div')
      .evaluate((el) => el.scrollTop)
  const scroll = await offset()
  await panel.getByRole('button', { name: 'Zoom in' }).click()
  const reset = panel.getByRole('button', { name: 'Reset map' })
  await reset.evaluate((el) => el.parentElement!.parentElement!.scrollTo(80, 60))
  const region = await reset.boundingBox()
  await page.clock.fastForward(56000)
  await expect(panel).toContainText('Collected 2 times')
  await expect(reset).toBeVisible()
  expect(await reset.boundingBox()).toEqual(region)
  await expect(panel).toContainText('Singapore')
  await page.keyboard.press('Escape')
  await expect(open).toBeFocused()
  await expect(page.getByRole('button', { name: /DISCARD|SAVE TO DEX/ })).toHaveCount(0)
  expect(await offset()).toBe(scroll)
  expect(lookups).toBe(1)
  expect(writes).toEqual([])
  expect(sent.join(' ')).not.toMatch(/103\.82123|1\.35213/)
})
for (const distribution of [true, false])
  for (const located of [true, false]) {
    test('pending map range=' + distribution + ' point=' + located, mock, async ({ page }) => {
      const layers = { range: distribution ? range : undefined, discovery: located ? point : null }
      await pendingCard(page, false, undefined, layers)
      await checkMap(page, layers, 'Found by Scout · Dec 15, 2026')
      await expect(page.locator('article')).not.toContainText('Collected')
    })
  }

test('pending map keeps the marker usable near the projection edge without a place name', mock, async ({
  page,
}) => {
  await page.route('**/regions.json', (r) => r.abort())
  await page.setViewportSize({ width: 320, height: 568 })
  await pendingCard(page, false, undefined, { discovery: { latitude: 90, longitude: -180 } })
  await page.getByRole('button', { name: 'Enlarge map' }).click()
  const panel = page.getByRole('dialog')
  const pin = panel.getByRole('button', { name: 'Your discovery' })
  await expect(pin).toBeInViewport({ ratio: 1 })
  await pin.click()
  await expect(panel.locator('section:focus')).toContainText('Place name unavailable')
})

test('pending map returns focus to the visible card map after rotation', mock, async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await pendingCard(page, false, undefined, { range })
  const open = page.getByRole('button', { name: 'Enlarge map' })
  await open.evaluate((el) => {
    document.documentElement.style.fontSize = '125%'
    el.scrollIntoView({ block: 'center' })
  })
  await open.press('Enter')
  await expect(page.getByRole('dialog', { name: 'MAP' })).toBeVisible()
  await page.setViewportSize({ width: 640, height: 320 })
  const zoom = page.getByRole('button', { name: 'Zoom in' })
  await zoom.press('Enter')
  const frame = page.getByRole('button', { name: 'Reset map' }).locator('../..')
  await expect(frame).toHaveCSS('outline-style', 'solid')
  await expect(frame).toBeInViewport({ ratio: 1 })
  await page.getByRole('button', { name: 'Reset map' }).click()
  await expect(zoom).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(open).toBeFocused()
  await expect(open).toBeInViewport({ ratio: 1 })
})
