import { expect, test } from '@playwright/test'
import { mock, player, scannerState } from '../../../fixtures/camera'
import { camera } from '../../../helpers/camera'

test('denied access keeps both exits, retry opens only the rear view, never uploads or stores a shot', mock, async ({
  page,
  context,
}) => {
  const writes: string[] = []
  page.on('request', (r) => {
    if (r.method() === 'POST' || r.method() === 'PUT') writes.push(r.url())
  })
  await camera(page, 'denied')
  await page.goto('/')
  const html = page.locator('html')
  await expect(page.getByRole('heading', { name: 'Allow camera access' })).toBeVisible()
  await expect(page.getByText(/Safari or Chrome/)).toBeVisible()
  await expect(page.getByRole('img', { name: 'Interrupted' })).toBeVisible()
  await expect(page.locator('input[type=file]')).toHaveCount(0)
  await page.getByRole('button', { name: 'DEX' }).click()
  await expect(page.locator('header')).toHaveText('MY DEX')
  await page.getByRole('button', { name: 'SCAN', exact: true }).click()
  await page.getByRole('button', { name: 'PROFILE' }).click()
  await expect(page.getByText(player.email)).toBeVisible()
  await page.getByRole('button', { name: 'SCAN', exact: true }).click()
  await expect(page.getByRole('button', { name: 'TRY AGAIN' })).toBeVisible()
  await page.evaluate(() => window.dispatchEvent(new Event('allow')))
  await page.getByRole('button', { name: 'TRY AGAIN' }).click()
  await expect(html).toHaveAttribute(
    'data-request',
    JSON.stringify({ video: { facingMode: { exact: 'environment' } }, audio: false }),
  )
  const summary = page.getByRole('button', { name: /Authorized admins/ })
  await expect(summary).toHaveAttribute('aria-expanded', 'false')
  await summary.click()
  await expect(page.getByText(/Access is logged/)).toBeVisible()
  await page.getByRole('button', { name: 'Hide details' }).click()
  await expect(summary).toBeVisible()
  await expect(page.locator('video')).toHaveJSProperty('paused', false)
  await expect(html).not.toHaveAttribute('data-location-requested')
  await expect(html).toHaveAttribute('data-settings', /continuous/)
  const flash = page.getByRole('button', { name: 'Flash' })
  await expect(flash).toHaveAttribute('aria-pressed', 'false')
  await flash.click()
  await expect(flash).toHaveAttribute('aria-pressed', 'true')
  await page.locator('video').click()
  await expect(html).toHaveAttribute('data-settings', /pointsOfInterest/)
  const [point] = JSON.parse((await html.getAttribute('data-settings'))!).pointsOfInterest
  expect(point.x).toBeCloseTo(0.5, 2)
  expect(point.y).toBeCloseTo(0.5, 2)
  await page.locator('video').evaluate((video) => {
    for (const [type, distance] of [
      ['touchstart', 50],
      ['touchmove', 200],
      ['touchend', 0],
    ] as const) {
      const touches = distance
        ? [0, distance].map((clientX, identifier) => new Touch({ identifier, target: video, clientX }))
        : []
      video.dispatchEvent(new TouchEvent(type, { touches, bubbles: true }))
    }
  })
  await expect(page.getByText('3.0×')).toBeVisible()
  await expect(html).toHaveAttribute('data-settings', /"torch":true/)
  await context.setOffline(true)
  await expect(page.getByText(/OFFLINE/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'SCAN', exact: true })).toBeDisabled()
  await page.getByText('PROFILE', { exact: true }).click()
  await expect(html).toHaveAttribute('data-released', '"ended"')
  await context.setOffline(false)
  await page.getByRole('button', { name: 'SCAN', exact: true }).click()
  await expect(page.locator('video')).toBeVisible()
  await expect(summary).toHaveCount(0)
  await expect(page.getByText(/SCAN takes and sends/)).toHaveCount(0)
  expect(await page.evaluate(() => [Object.keys(localStorage), sessionStorage.length])).toEqual([[], 0])
  expect(writes).toEqual([])
})

test('unsupported browser copies only the landing URL and offers manual copy', mock, async ({ page }) => {
  await camera(page, 'missing')
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (url: string) => {
          if (document.title === url) throw new Error()
          document.title = url
        },
      },
    })
  })
  await page.setViewportSize({ width: 640, height: 320 })
  await page.goto('/?private=hidden#secret')
  await expect(page.getByText(/Safari or Chrome/)).toBeVisible()
  const copy = page.getByText('COPY PAGE LINK')
  await copy.click()
  await expect(page.getByText('Link copied.')).toBeInViewport({ ratio: 1 })
  await expect(page).toHaveTitle(new URL('/', page.url()).href)
  await copy.click()
  await expect(page.getByText(/manually/)).toBeInViewport({ ratio: 1 })
  await expect(page.getByText(/manually/)).not.toContainText('hidden')
  await expect(page.locator('input[type=file]')).toHaveCount(0)
})

for (const mode of ['front', 'unknown'] as const)
  test('rejects a ' + mode + ' camera even when the browser ignores constraints', mock, async ({ page }) => {
    await camera(page, mode)
    await page.goto('/')
    await expect(page.getByText(/Safari or Chrome/)).toBeVisible()
    await expect(page.locator('video')).toBeHidden()
    await expect(page.locator('html')).toHaveAttribute('data-released', '"ended"')
  })

test('backgrounding releases the stream and a fresh view resets the torch', mock, async ({ page }) => {
  await camera(page, 'live')
  await page.goto('/')
  const flash = page.getByRole('button', { name: 'Flash' })
  await flash.click()
  await expect(flash).toHaveAttribute('aria-pressed', 'true')
  const visibility = (hidden: boolean) =>
    page.evaluate((hidden) => {
      Object.defineProperty(document, 'hidden', { configurable: true, value: hidden })
      document.dispatchEvent(new Event('visibilitychange'))
    }, hidden)
  await visibility(true)
  await expect(page.locator('html')).toHaveAttribute('data-released', '"ended"')
  await expect(page.locator('video')).toBeHidden()
  await visibility(false)
  await expect(flash).toHaveAttribute('aria-pressed', 'false')
})

test('session change discards a late permission grant', mock, async ({ page }) => {
  await camera(page, 'late')
  await page.goto('/')
  await expect(page.locator('html')).toHaveAttribute('data-request', /environment/)
  await page.route('**/v1/player/session', (r) =>
    r.fulfill({ status: 401, json: { code: 'unauthorized' } }),
  )
  await page.evaluate(() => new BroadcastChannel('player-session').postMessage('changed'))
  await expect(page.getByLabel('Email', { exact: true })).toBeVisible()
  await page.evaluate(() => window.dispatchEvent(new Event('grant')))
  await expect(page.locator('html')).toHaveAttribute('data-released', '"ended"')
  await expect(page.locator('video')).toHaveCount(0)
})

for (const locale of ['zh-CN', 'en'])
  test('basic camera, interruption and large text in ' + locale, mock, async ({ page, context }) => {
    await context.addCookies([
      { name: 'darwindex_language', value: locale.slice(0, 2), url: 'http://127.0.0.1' },
    ])
    await camera(page, 'basic')
    await page.goto('/')
    const video = page.locator('video')
    await expect(video).toBeVisible()
    await expect(page.getByRole('button', { name: /Flash|闪光灯/ })).toHaveCount(0)
    await expect(page.getByText(/×/)).toHaveCount(0)
    const notice = page.getByText(locale === 'en' ? /Authorized admins/ : /授权管理员/).locator('..')
    await expect(notice).toBeVisible()
    await page.addStyleTag({ content: 'html{font-size:125%}' })
    await page.evaluate(() => document.fonts.ready)
    for (const [width, height] of [
      [390, 884],
      [393, 852],
      [320, 568],
      [452, 800],
      [640, 320],
      [844, 390],
    ] as const) {
      await page.setViewportSize({ width, height })
      await expect(notice).toBeInViewport({ ratio: 1 })
      const frame = (await video.boundingBox())!
      const hint = (await notice.boundingBox())!
      expect(hint.y).toBeGreaterThan(frame.y + frame.height * 0.51 + 12)
      expect(hint.y + hint.height).toBeLessThan(frame.y + frame.height - 19)
      expect(hint.x).toBeGreaterThan(frame.x + 19)
      await expect(page.getByRole('button', { name: /^(PROFILE|个人资料)$/ })).toBeInViewport({
        ratio: 1,
      })
      expect(
        await notice.evaluate((el) => {
          el.scrollTop = el.scrollHeight
          return el.scrollHeight - el.clientHeight - el.scrollTop
        }),
      ).toBeLessThan(1)
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
    }
    await video.evaluate((el) =>
      ((el as HTMLVideoElement).srcObject as MediaStream)
        .getTracks()[0]!
        .dispatchEvent(new Event('ended')),
    )
    await expect(page.getByRole('heading', { name: /Camera interrupted|相机已中断/ })).toBeVisible()
    await expect(page.locator('html')).toHaveAttribute('data-released', '"ended"')
  })

for (const language of ['zh', 'en']) {
  test('returning viewfinder leaves the camera clear in ' + language, mock, async ({ page, context }) => {
    await context.addCookies([{ name: 'darwindex_language', value: language, url: 'http://127.0.0.1' }])
    await camera(page, 'basic')
    await page.route('**/v1/player/scanner?*', (route) =>
      route.fulfill({ json: scannerState({ returning: true }) }),
    )
    await page.goto('/')
    await expect(page.locator('video')).toBeVisible()
    await expect(page.locator('video').locator('..').getByRole('button')).toHaveCount(0)
    const scan = page.getByRole('button', { name: language === 'zh' ? '扫描' : 'SCAN', exact: true })
    await expect(scan).toBeEnabled()
  })
}
