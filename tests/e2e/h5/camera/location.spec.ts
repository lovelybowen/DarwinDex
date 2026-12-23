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
    await page.getByRole('button', { name: /SCAN sends a photo/ }).click()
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
  const panel = page.locator('article')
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
  await expect(panel).toContainText('Dec 15, 2026')
  await expect(panel).not.toContainText('Collected')
  const pin = panel.getByRole('button', { name: 'Your discovery' })
  await pin.click()
  await expect(panel).toContainText('Singapore')
  const reset = panel.getByRole('button', { name: 'Reset map' })
  const bounds = (await reset.boundingBox())!
  const before = (await pin.boundingBox())!
  await page.mouse.move(bounds.x + 25, bounds.y + 45)
  await page.mouse.down()
  await page.mouse.move(bounds.x + 85, bounds.y + 45, { steps: 6 })
  await page.mouse.up()
  const after = await pin.boundingBox()
  expect(after!.x - before.x).toBeCloseTo(60, 0)
  const region = await reset.boundingBox()
  await page.clock.fastForward(56000)
  await expect(panel).toContainText('Collected 2 times')
  await expect(reset).toBeVisible()
  expect(await reset.boundingBox()).toEqual(region)
  expect(await pin.boundingBox()).toEqual(after)
  await expect(panel).toContainText('Singapore')
  await page.keyboard.press('Escape')
  await expect(open).toBeFocused()
  await expect(page.getByRole('button', { name: /DISCARD|SAVE TO DEX/ })).toHaveCount(0)
  expect(lookups).toBe(1)
  expect(writes).toEqual([])
  expect(sent.join(' ')).not.toMatch(/103\.82123|1\.35213/)
})
for (const distribution of [true, false])
  for (const located of [true, false]) {
    test('pending map range=' + distribution + ' point=' + located, mock, async ({ page }) => {
      const layers = { range: distribution ? range : undefined, discovery: located ? point : null }
      await pendingCard(page, false, undefined, layers)
      await checkMap(page, layers, 'Dec 15, 2026')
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
  const panel = page.locator('article')
  const pin = panel.getByRole('button', { name: 'Your discovery' })
  await expect(pin).toBeInViewport({ ratio: 1 })
  await pin.click()
  await expect(panel.getByRole('status')).toContainText('Place name unavailable')
  await expect(panel.getByRole('status')).toBeInViewport({ ratio: 1 })
})

test('pending map returns focus to the visible card map after rotation', mock, async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  const distant = {
    ...range,
    geometry: { ...range.geometry, coordinates: [[[[120, -20], [130, -20], [120, -30], [120, -20]]]] },
  }
  await pendingCard(page, false, undefined, { range: distant })
  const open = page.getByRole('button', { name: 'Enlarge map' })
  await open.evaluate((el) => {
    document.documentElement.style.fontSize = '125%'
    el.scrollIntoView({ block: 'center' })
  })
  await open.press('Enter')
  const reset = page.getByRole('button', { name: 'Reset map' })
  await expect(reset).toBeFocused()
  await expect(page.locator('svg[viewBox="-180 -90 360 180"] path')).toBeInViewport({ ratio: 1 })
  await page.setViewportSize({ width: 640, height: 320 })
  await expect(reset).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(open).toBeFocused()
  await expect(open).toBeInViewport()
})

test('a range without attribution keeps both layers and omits the separator', mock, async ({ page }) => {
  const empty = { zh: '', en: '' }
  await pendingCard(page, false, undefined, {
    range: { ...range, properties: { source: empty, precision: empty } },
    discovery: point,
  })
  const open = page.getByRole('button', { name: 'Enlarge map' })
  await expect(open).toBeVisible()
  await expect(page.getByText('·', { exact: true })).toHaveCount(0)
  await open.click()
  const panel = page.locator('article')
  await expect(panel.getByRole('button', { name: 'Your discovery' })).toBeVisible()
  await expect(panel).toContainText('Species range')
  await expect(panel.getByText('·', { exact: true })).toHaveCount(0)
})

test('keyboard focus brings a panned discovery marker back into view', mock, async ({ page }) => {
  await pendingCard(page, false, undefined, { discovery: point })
  await page.getByRole('button', { name: 'Enlarge map' }).click()
  const reset = page.getByRole('button', { name: 'Reset map' })
  const pin = page.getByRole('button', { name: 'Your discovery' })
  const box = (await reset.boundingBox())!
  await page.mouse.move(box.x + 20, box.y + 50)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width - 20, box.y + 50, { steps: 6 })
  await page.mouse.up()
  await expect(pin).not.toBeInViewport()
  await reset.press('Tab')
  await expect(pin).toBeFocused()
  await expect(pin).toBeInViewport({ ratio: 1 })
})
