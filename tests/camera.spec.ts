import { whileHeld } from './helpers/concurrency'
import { point, range, checkMap, type Layers } from './map'
import { defaultProfile, summary } from './fixtures/growth'
import sharp from 'sharp'
import { randomUUID } from 'node:crypto'
import type { Decision } from '../apps/h5/app/collection-client'
import type { ScannerState } from '../apps/h5/app/scan-client'
import { playerCode } from './helpers/mail'
import { expect, test, type Page } from '@playwright/test'

const mock = { tag: '@mock' }
const player = {
  id: 'one',
  nickname: 'Scout',
  email: 'one@example.test',
  avatar: 'fox',
  timeZone: 'UTC',
}

async function camera(
  page: Page,
  mode: 'denied' | 'live' | 'missing' | 'late' | 'basic' | 'unknown' | 'front',
) {
  await page.route('**/v1/player/session', (route) => route.fulfill({ json: { player } }))
  await page.route('**/v1/player/profile', (r) => r.fulfill({ json: defaultProfile }))
  await page.route('**/v1/player/growth', (r) => r.fulfill({ json: summary }))
  await page.route('**/v1/player/dex*', (route) =>
    route.fulfill({
      json: {
        serverTime: new Date().toISOString(),
        nextDeadline: null,
        unread: false,
        openSpecies: 0,
        collectedSpecies: 0,
        next: null,
        entries: [],
      },
    }),
  )
  await page.route('**/v1/player/scanner?*', (route) =>
    route.fulfill({ json: { allowance: 5, remaining: 5, active: null, restriction: null } }),
  )
  await page.addInitScript((mode) => {
    const record = (key: string, value: unknown) => {
      document.documentElement.dataset[key] = JSON.stringify(value)
    }
    navigator.geolocation.getCurrentPosition = (_, denied) => {
      record('locationRequested', true)
      denied?.({ code: 1, message: 'Denied', PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 })
    }
    if (mode === 'missing') {
      Object.defineProperty(navigator, 'mediaDevices', { value: undefined })
      return
    }
    navigator.mediaDevices.getUserMedia = async (request) => {
      record('request', request)
      if (mode === 'denied') throw new DOMException('Denied', 'NotAllowedError')
      const canvas = document.createElement('canvas')
      canvas.width = 640
      canvas.height = 480
      const stream = canvas.captureStream(5)
      const track = stream.getVideoTracks()[0]!
      const stop = track.stop.bind(track)
      track.stop = () => {
        stop()
        record('released', track.readyState)
      }
      if (mode === 'late')
        await new Promise((resolve) => window.addEventListener('grant', resolve, { once: true }))
      track.getSettings = () => ({
        facingMode: mode === 'front' ? 'user' : mode === 'unknown' ? undefined : 'environment',
      })
      if (mode === 'live') {
        track.getCapabilities = () => ({
          facingMode: ['environment'],
          focusMode: ['continuous'],
          pointsOfInterest: true,
          torch: [true, false],
          zoom: { min: 1, max: 3, step: 0.25 },
        })
        let settings = { facingMode: 'environment', torch: false, zoom: 1 }
        track.getSettings = () => settings
        track.applyConstraints = async (constraints) => {
          settings = { ...settings, ...constraints?.advanced?.[0] } as typeof settings
          record('settings', settings)
        }
      }
      canvas.getContext('2d')!.fillRect(0, 0, 640, 480)
      return stream
    }
    window.addEventListener('allow', () => {
      mode = 'live'
    })
  }, mode)
}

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
  await expect(page.getByText(/Authorized admins/)).toContainText('card or account deletion')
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
  await page.getByText('SCAN takes and sends one photo.').click()
  await expect(page.getByText(/Authorized admins/)).toBeVisible()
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
  await expect(page.getByLabel('Email address')).toBeVisible()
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
    const notice = page.getByText(locale === 'en' ? /Authorized admins/ : /授权管理员/)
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

for (const lost of [false, true])
  test(
    lost
      ? 'one SCAN freezes the camera and recovers a lost receipt without a second upload'
      : 'one SCAN shows the guide before the pending card, which can reopen the same guide',
    async ({ page }) => {
      const { localSql } = await import('./fixtures/services')
      const email = randomUUID() + '@example.test'
      localSql("insert into public.player_admissions(email) values (:'email')", { email })
      await camera(page, 'live')
      await page.unroute('**/v1/player/session')
      await page.unroute('**/v1/player/dex*')
      await page.unroute('**/v1/player/growth')
      await page.unroute('**/v1/player/profile')
      await page.unroute('**/v1/player/scanner?*')
      await page.goto('/')
      await page.getByLabel('Email address').fill(email)
      await page.getByRole('checkbox').check()
      await page.getByRole('button', { name: 'Email me a code' }).click()
      await expect(page.getByLabel('Email code')).toBeVisible()
      await page.getByLabel('Email code').fill(await playerCode(email))
      await page.getByRole('button', { name: 'VERIFY EMAIL' }).click()
      await expect(page.getByText('5/5')).toBeVisible()
      const discovery = { latitude: 43.12345, longitude: -122.0321 }
      if (lost)
        await page.evaluate((coords) => {
          navigator.geolocation.getCurrentPosition = (success, _, options) => {
            document.documentElement.dataset.locationRequested = JSON.stringify(options)
            success({
              coords: { ...coords, accuracy: 2, altitude: 52 },
              timestamp: Date.now(),
            } as GeolocationPosition)
          }
        }, discovery)
      let uploads = 0
      page.on('request', (r) => {
        if (r.method() === 'PUT') uploads++
        if (r.url().endsWith('/uploads')) expect(r.postDataJSON()).not.toHaveProperty('discovery')
        expect(r.url()).not.toContain('43.12345')
      })
      let accepted: { id: string } | undefined
      await page.route('**/v1/player/observations', async (route) => {
        const response = await route.fetch()
        expect(route.request().postDataJSON().discovery).toEqual(lost ? discovery : undefined)
        accepted = await response.json()
        expect(accepted).not.toHaveProperty('discovery')
        expect(await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]))).not.toContain(
          '43.12345',
        )
        if (lost) await route.abort()
        else {
          // A slow receipt can arrive after the worker has already completed.
          const { id } = await response.json()
          await expect
            .poll(
              () =>
                localSql("select count(*) from public.player_cards where observation_id=:'id'", { id }),
              { timeout: 12000 },
            )
            .toBe('1')
          await route.fulfill({ response })
        }
      })
      const lookup = lost ? page.waitForResponse('**/v1/player/submissions/*') : null
      await page.getByRole('button', { name: 'SCAN', exact: true }).click()
      await expect(page.locator('header')).toHaveText('ANALYZING')
      await expect(page.getByRole('button', { name: /ANALYZING/ })).toBeDisabled()
      await expect(page.locator('video')).toHaveCount(0)
      if (lookup) expect(await (await lookup).json()).toEqual(accepted)
      await expect(page.getByText('Felis catus')).toBeVisible({ timeout: 15000 })
      expect(accepted).toMatchObject({ charged: 1, remaining: 4 })
      await expect(page.locator('html')).toHaveAttribute(
        'data-location-requested',
        lost ? /maximumAge":0/ : /true/,
      )
      const point = localSql(
        "select count(*) from public.discovery_locations where observation_id=:'id' and latitude=43.12345 and longitude=-122.0321",
        { id: accepted!.id },
      )
      expect(point).toBe(lost ? '1' : '0')
      if (!lost) {
        await expect(page.getByText('78%')).toBeVisible()
        await expect(page.getByText(/Can you spot the M/)).toBeVisible()
        await page.getByRole('button', { name: 'Close' }).click()
        await expect(page.getByText('ASK DR. LIN')).toBeVisible()
      }
      await expect(page.getByText('100%')).toBeVisible({ timeout: 15000 })
      await expect(page.getByText('Auto-save to Dex in', { exact: false })).toBeVisible()
      if (!lost) {
        await expect(page.getByText('OVR 64')).toBeVisible()
        await expect(page.getByText('M-shaped forehead stripes, White bib')).toBeVisible()
        await expect(page.getByRole('button', { name: 'SAVE TO DEX' })).toBeEnabled()
        await expect(page.getByText(/SHARE|NEW|XP earned/)).toHaveCount(0)
        const opened = page.getByRole('dialog')
        await page.getByText('View original photo').click()
        await expect(opened.getByText('2/2')).toBeVisible()
        await opened.getByRole('button', { name: 'PIXEL ART' }).click()
        await expect(opened.getByText('1/2')).toBeVisible()
        await opened.getByText('BACK TO CARD').click()
        await page.getByText('Ask Dr. Lin').click()
        await expect(opened.getByText(/Can you spot the M/)).toBeVisible()
        await page.keyboard.press('Escape')
        await expect(opened).toHaveCount(0)
      }
      await page.reload()
      await expect(page.getByText('100%')).toBeVisible()
      await expect(page.getByText('DR. LIN', { exact: true })).toHaveCount(0)
      await expect(page.locator('video')).toHaveCount(0)
      expect(uploads).toBe(1)
      let writes = 0
      let checks = 0
      if (lost) {
        await page.setViewportSize({ width: 640, height: 320 })
        await page.evaluate(() => (document.documentElement.style.fontSize = '125%'))
        await page.route('**/v1/player/cards/*/save', (r) => r.abort(), { times: 1 })
        await page.getByRole('button', { name: 'SAVE TO DEX' }).click()
        await expect(page.locator('nav').getByRole('alert')).toHaveText('UNCONFIRMED')
        await expect(page.getByRole('button', { name: 'RETRY SAVE' })).toBeInViewport({ ratio: 1 })
      }
      await page.route('**/v1/player/cards/*/save', async (route) => {
        writes++
        const response = await route.fetch()
        expect(response.status()).toBe(200)
        if (lost) {
          // The commit succeeds, but the reply and the immediate GET are both lost.
          await page.route('**/v1/player/cards/*?*', (r) => r.abort(), { times: 1 })
          await route.abort()
        } else await route.fulfill({ response })
      })
      page.on('request', (r) => {
        if (
          r.method() === 'GET' &&
          r.url().includes('/v1/player/cards/') &&
          r.url().includes('requestId=')
        )
          checks++
      })
      const save = page.getByRole('button', { name: lost ? 'RETRY SAVE' : 'SAVE TO DEX' })
      await save.evaluate((btn) => {
        const button = btn as HTMLButtonElement
        button.click()
        button.click()
      })
      if (lost) {
        await expect.poll(() => checks).toBe(2)
        await expect(page.locator('nav').getByRole('alert')).toHaveText('UNCONFIRMED')
        await page.reload()
      }
      await expect(page.getByRole('heading', { name: 'NEW SPECIES!' })).toBeVisible()
      await expect(page.getByText('+60 XP')).toBeVisible()
      await expect(page.getByText('60 / 100 XP')).toBeVisible()
      expect(writes).toBe(1)
      expect(checks).toBe(lost ? 3 : 0)
      await page.getByRole('button', { name: 'CONTINUE' }).click()
      await expect(page.getByText('4/5')).toBeVisible()
      await expect(page.getByRole('button', { name: 'DEX', exact: true })).toHaveAttribute(
        'aria-description',
        'New collection',
      )
      await page.reload()
      await expect(page.getByText('4/5')).toBeVisible()
      await expect(page.getByText('NEW SPECIES!')).toHaveCount(0)
      if (!lost) {
        await page.getByRole('button', { name: 'PROFILE', exact: true }).click()
        await page.getByRole('button', { name: /60 \/ 100 XP/ }).click()
        await expect(page.getByRole('dialog')).toContainText('40 XP to go')
        await page.getByRole('button', { name: 'CLOSE' }).click()
        await page.getByRole('button', { name: /Streak.*1 day/ }).click()
        await expect(page.getByRole('heading', { name: '1 day in a row' })).toBeVisible()
        await page.getByRole('button', { name: 'BACK TO PROFILE' }).click()
        await page.getByRole('button', { name: /Edit profile/ }).click()
        await page.getByLabel('Nickname', { exact: true }).fill('New Scout')
        await page.getByRole('button', { name: 'SAVE NAME' }).click()
        await expect(page.getByRole('heading', { name: 'New Scout' })).toBeVisible()
        await page.getByRole('button', { name: 'Choose avatar' }).click()
        await page.getByRole('button', { name: /Domestic Cat/i }).click()
        await page.getByRole('button', { name: 'SAVE AVATAR' }).click()
        await expect(page.getByRole('img', { name: 'Your avatar' })).toHaveJSProperty(
          'naturalWidth',
          256,
        )
        await page.getByRole('button', { name: /Species/ }).click()
        await expect(page.getByText('Clear filters')).toBeVisible()
      } else await page.getByRole('button', { name: 'DEX', exact: true }).click()
      await expect(page.locator('article').getByText('NEW')).toBeVisible()
      await expect(page.locator('article img')).toHaveJSProperty('naturalWidth', 1024)
      const dex = page.getByRole('button', { name: 'DEX', exact: true })
      await expect(dex).toHaveAttribute('aria-description', 'New collection')
      await page.locator('article button').first().click()
      await expect(page.getByText('1 CARD', { exact: true })).toBeVisible()
      if (!lost) await expect(page.getByText('New Scout', { exact: true })).toBeVisible()
      await expect(page.getByRole('button', { name: 'Next card' })).toHaveCount(0)
      await expect(dex).not.toHaveAttribute('aria-description', 'New collection')
      await dex.click()
      await expect(page.locator('article img')).toHaveJSProperty('naturalWidth', 1024)
      await expect(page.locator('article').getByText('NEW')).toHaveCount(0)
      await page.getByRole('button', { name: 'SCAN', exact: true }).click()
      await expect(dex).not.toHaveAttribute('aria-description', 'New collection')
      expect(writes).toBe(1)
    },
  )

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
  await expect(page.getByLabel('Email address')).toBeVisible()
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

test('the guide waits for confirmation, switches languages, closes and reopens without another identification', mock, async ({
  page,
}) => {
  await camera(page, 'live')
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  const id = randomUUID()
  await page.route('**/v1/player/scanner?*', (r) =>
    r.fulfill({ json: { active: { id }, remaining: 4, restriction: null } }),
  )
  await page.route('**/' + id + '/photo?*', (r) => r.fulfill({ path: 'tests/fixtures/01D.png' }))
  let confirmed = false
  let reads = 0
  const writes: string[] = []
  page.on('request', (request) => {
    if (request.method() === 'POST') writes.push(request.url())
  })
  await page.route('**/observations/' + id + '?*', (r) => {
    reads++
    expect(r.request().headers()['x-player-id']).toBe(player.id)
    return r.fulfill({
      json: {
        id,
        stage: confirmed ? 'identified' : 'identifying',
        identification: confirmed
          ? {
              scientificName: 'Felis catus',
              commonName: { zh: '家猫', en: 'Domestic cat' },
              traits: [{ zh: '白胸毛', en: 'White bib' }],
              guide: { zh: '看见它的白胸毛了吗？', en: 'Can you spot the white bib on its chest?' },
            }
          : null,
      },
    })
  })
  await page.goto('/')
  await expect(page.getByText('38%')).toBeVisible()
  await expect(page.getByText('DR. LIN')).toHaveCount(0)
  confirmed = true
  await expect(page.getByText('Felis catus')).toBeVisible()
  const n = reads
  await page.getByText('Show all').click()
  const speech = page.getByRole('button', { name: /Felis catus/ })
  await expect(speech).toHaveJSProperty(
    'innerText',
    'It’s a domestic cat, Felis catus! Can you spot the white bib on its chest?',
  )
  await page.evaluate(() => {
    document.cookie = 'darwindex_language=zh; Path=/'
    window.dispatchEvent(new Event('focus'))
  })
  await expect(page.getByText('林博士')).toBeVisible()
  expect(await speech.innerText()).toBe('这是家猫，学名是Felis catus！看见它的白胸毛了吗？')
  await page.getByText('关闭', { exact: true }).click()
  await page.getByText('请林博士讲解').click()
  await expect(speech).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByText('请林博士讲解')).toBeFocused()
  expect(reads).toBe(n)
  await page.getByText('请林博士讲解').click()
  await speech.click()
  await expect(speech).toHaveJSProperty('innerText', '这是家猫，学名是Felis catus！看见它的白胸毛了吗？')
  await page.context().setOffline(true)
  const offlineAlert = page.getByRole('main').getByRole('alert')
  await expect(offlineAlert).toBeVisible()
  await expect(offlineAlert).toContainText('连接中断。恢复联网后会自动核对本次扫描，请勿重复提交。')
  await expect(page.getByText('83%')).toBeVisible()
  await page.context().setOffline(false)
  await expect(page.getByText('请林博士讲解')).toBeVisible()
  await expect(speech).toHaveCount(0)
  await page.reload()
  await expect(page.getByText('请林博士讲解')).toBeVisible()
  await expect(speech).toHaveCount(0)
  expect(writes).toEqual([])
})

test('a late identification cannot reveal the previous player’s guide after an account switch', mock, async ({
  page,
}) => {
  await camera(page, 'live')
  const id = randomUUID()
  const path = '**/observations/' + id + '?*'
  await page.route('**/v1/player/scanner?*', (r) =>
    r.fulfill({
      json: {
        active: r.request().headers()['x-player-id'] === player.id ? { id } : null,
        remaining: 4,
        allowance: 5,
        restriction: null,
      },
    }),
  )
  await page.route('**/' + id + '/photo?*', (r) => r.fulfill({ path: 'tests/fixtures/01D.png' }))
  let release!: () => void
  const pending = new Promise<void>((resolve) => {
    release = resolve
  })
  let delivered!: () => void
  const finished = new Promise<void>((resolve) => {
    delivered = resolve
  })
  await page.route(path, async (r) => {
    await pending
    await r.fulfill({
      json: {
        id,
        stage: 'identified',
        identification: {
          scientificName: 'Felis catus',
          commonName: { zh: '家猫', en: 'Domestic cat' },
          traits: [{ zh: '白胸毛', en: 'White bib' }],
          guide: { zh: '白胸毛', en: 'White bib' },
        },
      },
    })
    delivered()
  })
  const reading = page.waitForRequest(path)
  await page.goto('/')
  expect((await reading).headers()['x-player-id']).toBe(player.id)
  await page.route('**/v1/player/session', (r) =>
    r.fulfill({ json: { player: { ...player, id: 'two', email: 'two@example.test' } } }),
  )
  await page.evaluate(() => new BroadcastChannel('player-session').postMessage('changed'))
  await expect(page.locator('video')).toBeVisible()
  release()
  await finished
  await expect(page.getByText('Felis catus')).toHaveCount(0)
  await expect(page.getByRole('img', { name: 'Frozen photo' })).toHaveCount(0)
  await page.getByRole('button', { name: 'PROFILE' }).click()
  await expect(page.getByText('two@example.test')).toBeVisible()
})

function scannerState(changes: Partial<ScannerState>): ScannerState {
  const state = {
    allowance: 5,
    dailyRemaining: 5,
    extraRemaining: 0,
    used: 0,
    active: null,
    restriction: null,
    serverTime: new Date().toISOString(),
    resetAt: new Date(Date.now() + 600000).toISOString(),
    ...changes,
  }
  return { ...state, remaining: state.dailyRemaining + state.extraRemaining }
}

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

for (const reason of ['no_animal', 'unclear', 'ambiguous', 'outside', 'paused', 'failed'] as const) {
  test(
    'scan result ' + reason + ' releases the camera and Scan Again never submits',
    mock,
    async ({ page }) => {
      await camera(page, 'live')
      const id = randomUUID()
      const exhausted = reason === 'outside'
      const paused = reason === 'paused'
      const returned = reason === 'failed'
      const writes: string[] = []
      page.on('request', (r) => {
        if (['POST', 'PUT'].includes(r.method())) writes.push(r.url())
      })
      await page.route('**/v1/player/scanner?*', (r) =>
        r.fulfill({
          json: scannerState({
            dailyRemaining: exhausted ? 0 : paused || returned ? 5 : 4,
            extraRemaining: paused ? 1 : 0,
            used: exhausted ? 5 : paused || returned ? 0 : 1,
            restriction: exhausted ? 'exhausted' : null,
            resultId: id,
          }),
        }),
      )
      await page.route('**/observations/' + id + '/result?*', (r) =>
        r.fulfill({
          json: {
            id,
            reason,
            settlement: paused ? 'carryover' : returned ? 'returned' : 'used',
            species: paused
              ? { scientificName: 'Felis catus', commonName: { zh: '家猫', en: 'Domestic Cat' } }
              : exhausted
                ? { scientificName: 'Ailurus fulgens', commonName: { zh: '小熊猫', en: 'Red Panda' } }
                : null,
          },
        }),
      )
      await page.goto('/')
      const title = returned
        ? 'Card creation failed'
        : paused
          ? 'Collection paused'
          : exhausted
            ? 'Not in the Dex yet'
            : reason === 'no_animal'
              ? 'No animal found'
              : 'Hard to tell'
      await expect(page.getByRole('heading', { name: title })).toBeVisible()
      await expect(
        page.getByText(paused ? '1 added on the confirmation day' : returned ? '1 returned' : '1 used'),
      ).toBeVisible()
      await expect(page.getByText(/DR. LIN|ASK DR. LIN|SAVE TO DEX/)).toHaveCount(0)
      await expect(page.locator('html')).not.toHaveAttribute('data-request')
      if (exhausted) await expect(page.getByText('Ailurus fulgens')).toBeVisible()
      if (paused) await expect(page.getByText('6 SCANS', { exact: true })).toBeVisible()
      if (reason === 'no_animal' || paused || returned) {
        await page.reload()
        await expect(page.getByRole('heading', { name: title })).toBeVisible()
      }
      await page.getByRole('button', { name: 'SCAN AGAIN' }).click()
      if (exhausted) {
        await expect(page.getByText('All scans used')).toBeVisible()
        await expect(page.locator('html')).not.toHaveAttribute('data-request')
      } else {
        await expect(page.locator('video')).toBeVisible()
        await expect(page.getByRole('button', { name: 'SCAN', exact: true })).toBeEnabled()
      }
      expect(writes).toEqual([])
    },
  )
}

for (const revoked of [false, true])
  test(
    'a terminal result during ' +
      (revoked ? 'photo restore' : 'progress polling') +
      ' replaces the frozen view',
    mock,
    async ({ page }) => {
      await camera(page, 'live')
      const id = randomUUID()
      let ended = false
      await page.route('**/v1/player/scanner?*', (r) =>
        r.fulfill({
          json: scannerState({
            active: ended
              ? null
              : {
                  id,
                  submissionId: randomUUID(),
                  receivedAt: new Date().toISOString(),
                  remaining: 4,
                  status: 'queued',
                  charged: 1,
                },
            resultId: ended ? id : null,
            dailyRemaining: 4,
            used: ended ? 1 : 0,
          }),
        }),
      )
      await page.route('**/' + id + '/photo?*', (r) => {
        if (revoked) {
          ended = true
          return r.fulfill({ status: 404, json: { code: 'not_found' } })
        }
        return r.fulfill({ path: 'tests/fixtures/01D.png' })
      })
      await page.route('**/observations/' + id + '?*', (r) => {
        ended = true
        return r.fulfill({ json: { id, stage: 'unconfirmed', identification: null } })
      })
      await page.route('**/' + id + '/result?*', (r) =>
        r.fulfill({ json: { id, reason: 'no_animal', settlement: 'used', species: null } }),
      )
      await page.goto('/')
      await expect(page.getByText('No animal found')).toBeVisible()
      await expect(page.getByRole('img', { name: 'Frozen photo' })).toHaveCount(0)
      await expect(page.locator('video')).toHaveCount(0)
      await page.getByRole('button', { name: 'DEX' }).click()
      await page.getByRole('button', { name: 'SCAN', exact: true }).click()
      await expect(page.locator('video')).toBeVisible()
    },
  )

test('dismissed scan results stay dismissed across two accounts sharing a browser', mock, async ({ page }) => {
  await camera(page, 'live')
  const accounts = [randomUUID(), randomUUID()]
  const outcomes = [randomUUID(), randomUUID()]
  let current = 0
  await page.route('**/v1/player/session', (r) =>
    r.fulfill({ json: { player: { ...player, id: accounts[current] } } }),
  )
  await page.route('**/v1/player/scanner?*', (r) =>
    r.fulfill({ json: scannerState({ resultId: outcomes[current], dailyRemaining: 4, used: 1 }) }),
  )
  await page.route('**/observations/*/result?*', (r) =>
    r.fulfill({
      json: { id: outcomes[current], reason: 'no_animal', settlement: 'used', species: null },
    }),
  )
  for (current of [0, 1]) {
    await page.goto('/')
    await page.getByRole('button', { name: 'SCAN AGAIN' }).click()
    await expect(page.locator('video')).toBeVisible()
  }
  current = 0
  await page.reload()
  await expect(page.locator('video')).toBeVisible()
  const keys = await page.evaluate(() => Object.keys(localStorage).join(' '))
  for (const account of accounts) expect(keys).not.toContain(account)
})

test('waiting from the tap includes upload time and exits only at 60 seconds without starting over', mock, async ({
  page,
}) => {
  await page.clock.install()
  await camera(page, 'live')
  const id = randomUUID()
  let accepted = false
  let unknown = false
  const writes: string[] = []
  const receipt = {
    id,
    submissionId: randomUUID(),
    receivedAt: new Date().toISOString(),
    status: 'queued' as const,
    remaining: 0,
    charged: 1 as const,
  }
  await page.route('**/v1/player/scanner?*', (r) =>
    r.fulfill({
      json: scannerState({
        active: accepted ? receipt : null,
        dailyRemaining: accepted ? 0 : 1,
        restriction: accepted ? 'exhausted' : null,
        serverTime: receipt.receivedAt,
      }),
    }),
  )
  await page.route('**/v1/player/uploads', (r) =>
    r.fulfill({ json: { putUrl: 'http://127.0.0.1:3000/photo' } }),
  )
  let finishUpload!: () => void
  const put = new Promise<void>((resolve) => {
    finishUpload = resolve
  })
  await page.route('**/photo', async (r) => {
    await put
    await r.fulfill({ status: 200 })
  })
  await page.route('**/v1/player/observations', (r) => {
    accepted = true
    receipt.submissionId = r.request().postDataJSON().submissionId
    return r.fulfill({ json: receipt })
  })
  await page.route('**/' + id + '/photo?*', (r) => r.fulfill({ path: 'tests/fixtures/01D.png' }))
  await page.route('**/observations/' + id + '?*', (r) =>
    r.fulfill({ json: { id, stage: unknown ? 'unknown' : 'identifying', identification: null } }),
  )
  page.on('request', (r) => {
    if (['PUT', 'POST'].includes(r.method())) writes.push(r.method())
  })
  await page.goto('/')
  await page.evaluate(() =>
    document.addEventListener(
      'click',
      () => {
        document.documentElement.dataset.tappedAt = String(Date.now())
      },
      { once: true, capture: true },
    ),
  )
  const putSent = page.waitForRequest('**/photo')
  await page.getByRole('button', { name: 'SCAN', exact: true }).click()
  await putSent
  const dex = page.getByRole('button', { name: 'Dex', exact: true })
  await page.clock.fastForward(10000)
  await expect(page.getByText('Taking a closer look…')).toHaveCount(0)
  finishUpload()
  await expect(page.getByText('38%')).toBeVisible()
  const advanceTo = async (seconds: number) => {
    const elapsed = await page.evaluate(
      () => Date.now() - Number(document.documentElement.dataset.tappedAt),
    )
    await page.clock.fastForward(Math.max(1, seconds * 1000 - elapsed))
  }
  await advanceTo(15)
  await expect(page.getByText('Taking a closer look…')).toBeVisible()
  await advanceTo(30)
  await expect(page.getByText('Taking a little longer. Please wait.')).toBeVisible()
  unknown = true
  await advanceTo(59)
  await expect(dex).toHaveCount(0)
  await expect(page.getByText(/We’re checking the result/)).toBeVisible()
  await expect(page.getByText('38%')).toBeVisible()
  await advanceTo(60)
  await expect(dex).toBeVisible()
  await page.getByRole('button', { name: 'KEEP WAITING' }).click()
  await expect(dex).toHaveCount(0)
  await page.getByText('Wait options').click()
  await dex.click()
  await expect(page.locator('header')).toHaveText('MY DEX')
  await page.getByRole('button', { name: 'SCAN', exact: true }).click()
  await expect(dex).toBeVisible()
  await expect(page.getByText('38%')).toBeVisible()
  await expect(page.locator('video')).toHaveCount(0)
  await page.reload()
  await expect(dex).toBeVisible()
  await expect(page.getByText('38%')).toBeVisible()
  await page.getByRole('button', { name: 'Profile', exact: true }).click()
  await expect(page.getByText(player.email)).toBeVisible()
  await page.getByRole('button', { name: 'SCAN', exact: true }).click()
  await expect(page.getByText('KEEP WAITING')).toBeVisible()
  expect(writes).toEqual(['POST', 'PUT', 'POST'])
})

for (const late of [false, true])
  test(
    late
      ? 'a delayed save with an automatic receipt keeps the current card open'
      : 'last scan becomes a pending card while away and keeps the original 29th minute deadline',
    mock,
    async ({ page, context }) => {
      await page.clock.install()
      await camera(page, 'live')
      const id = randomUUID()
      const cardId = randomUUID()
      const receivedAt = '2026-12-15T12:00:00Z'
      const receipt = {
        id,
        submissionId: randomUUID(),
        receivedAt,
        status: 'queued' as const,
        remaining: 0,
        charged: 1 as const,
      }
      const writes: string[] = []
      page.on('request', (r) => {
        if (r.method() !== 'GET' && r.method() !== 'OPTIONS') writes.push(r.url())
      })
      await page.route('**/v1/player/scanner?*', (r) =>
        r.fulfill({
          json: scannerState({
            active: receipt,
            dailyRemaining: 0,
            restriction: 'exhausted',
            serverTime: '2026-12-15T12:01:00Z',
          }),
        }),
      )
      await page.route('**/' + id + '/photo?*', (r) => r.fulfill({ path: 'tests/fixtures/01D.png' }))
      let ready = false
      const identification = {
        scientificName: 'Felis catus',
        commonName: { zh: '家猫', en: 'Domestic Cat' },
        traits: [{ zh: '白胸毛', en: 'White bib' }],
        guide: { zh: '白胸毛', en: 'White bib' },
      }
      await page.route('**/observations/' + id + '?*', (r) =>
        r.fulfill({
          json: ready
            ? { id, stage: 'identified', identification, cardId, drawing: 'ready' }
            : { id, stage: 'identifying', identification: null },
        }),
      )
      await page.route('**/' + id + '/card?*', (r) =>
        r.fulfill({
          json: {
            id: cardId,
            nickname: 'Scout',
            rarity: 'common',
            foundOn: '2026-12-15',
            createdAt: '2026-12-15T12:02:00Z',
            expiresAt: '2026-12-15T12:32:00Z',
            serverTime: '2026-12-15T12:31:05Z',
            stats: [58, 62, 44, 86, 65, 70],
            introduction: { zh: '家猫', en: 'Domestic Cat' },
            fact: { zh: '胡须', en: 'Whiskers' },
          },
        }),
      )
      await page.route('**/' + id + '/illustration?*', (r) =>
        r.fulfill({ body: art, contentType: 'image/png' }),
      )
      const art = await sharp('tests/fixtures/01D.png').resize(1024, 1024).png().toBuffer()
      await page.goto('/')
      await expect(page.getByText('38%')).toBeVisible()
      await context.setOffline(true)
      await expect(page.getByText(/Connection lost/)).toBeVisible()
      await expect(page.getByText('38%')).toBeVisible()
      await page.getByText('Dex', { exact: true }).click()
      ready = true
      await context.setOffline(false)
      await expect(page.locator('header')).toHaveText('MY DEX')
      await page.getByRole('button', { name: 'SCAN', exact: true }).click()
      await expect(page.getByText('100%')).toBeVisible()
      await expect(page.getByText(/Auto-save to Dex in 00:5[0-5]/)).toBeVisible()
      await expect(page.getByText('All scans used')).toHaveCount(0)
      await expect(page.getByText('DR. LIN', { exact: true })).toHaveCount(0)
      let checked = false
      const decision = {
        id: cardId,
        original: false,
        status: 'collected',
        currentCopies: 2,
        receipt: { copies: 1, firstXp: 50, method: 'automatic' },
      }
      if (late) {
        await page.clock.fastForward(52000)
        const post = page.waitForRequest('**/v1/player/cards/' + cardId + '/save')
        let reply!: () => void
        const committed = new Promise<void>((resolve) => {
          reply = resolve
        })
        await page.route('**/v1/player/cards/' + cardId + '/save', async (route) => {
          await committed
          await route.fulfill({ json: decision })
        })
        await page.getByRole('button', { name: 'SAVE TO DEX', exact: true }).click()
        await post
        await page.clock.fastForward(4000)
        reply()
      } else {
        await page.route('**/v1/player/cards/' + cardId + '?*', (r) => {
          checked = true
          return r.fulfill({ json: decision })
        })
        await page.getByText('View original photo').click()
        const viewer = page.getByRole('dialog')
        await expect(viewer.getByText('2/2')).toBeVisible()
        await page.clock.fastForward(56000)
        await expect.poll(() => checked).toBe(true)
        await expect(viewer.getByText('2/2')).toBeVisible()
        await viewer.getByText('BACK TO CARD').click()
      }
      await expect(page.getByText('2 CARDS')).toBeVisible()
      await expect(page.getByText('MY CARD')).toBeVisible()
      await expect(page.getByText('SAVE TO DEX')).toHaveCount(0)
      await expect(page.getByText('SHARE')).toBeDisabled()
      await expect(page.getByText('NEW SPECIES!')).toHaveCount(0)
      expect(writes).toHaveLength(late ? 1 : 0)
    },
  )

test('unconfirmed receipt stays pending while away and is looked up before any retry', mock, async ({
  page,
}) => {
  await page.clock.install()
  await camera(page, 'live')
  await page.addInitScript(() => {
    const setItem = Storage.prototype.setItem
    Storage.prototype.setItem = function (key, value) {
      if (this === localStorage) throw new DOMException('Full', 'QuotaExceededError')
      return setItem.call(this, key, value)
    }
  })
  let attempts = 0
  let checks = 0
  let submissionId = ''
  const id = randomUUID()
  await page.route('**/v1/player/uploads', (r) =>
    r.fulfill({ json: { putUrl: 'http://127.0.0.1:3000/photo' } }),
  )
  await page.route('**/photo', (r) => r.fulfill({ status: 200 }))
  await page.route('**/v1/player/observations', (r) => {
    attempts++
    submissionId = r.request().postDataJSON().submissionId
    return r.abort()
  })
  let recovered = false
  const receipt = () => ({
    id,
    submissionId,
    status: 'queued' as const,
    remaining: 4,
    charged: 1 as const,
    receivedAt: new Date().toISOString(),
  })
  await page.route('**/v1/player/submissions/*', (r) => {
    checks++
    expect(r.request().url()).toContain(submissionId)
    return recovered ? r.fulfill({ json: receipt() }) : r.abort()
  })
  await page.route('**/' + id + '/photo?*', (r) => r.fulfill({ path: 'tests/fixtures/01D.png' }))
  await page.route('**/observations/' + id + '?*', (r) =>
    r.fulfill({ json: { id, stage: 'identifying', identification: null } }),
  )
  await page.goto('/')
  await page.getByRole('button', { name: 'SCAN', exact: true }).click()
  await expect(page.getByText(/Connection lost/)).toBeVisible()
  await page.clock.fastForward(30000)
  await expect.poll(() => checks).toBeGreaterThan(0)
  await page.reload()
  await expect(page.getByText(/Connection lost/)).toBeVisible()
  await page.clock.fastForward(30500)
  await expect(page.getByText(/Receipt not confirmed/)).toBeVisible()
  await page.setViewportSize({ width: 640, height: 320 })
  await page.addStyleTag({ content: 'html{font-size:125%}' })
  for (const name of ['KEEP WAITING', 'Dex', 'Profile'])
    await expect(page.getByRole('button', { name, exact: true })).toBeInViewport({ ratio: 1 })
  await page.getByText('Profile', { exact: true }).click()
  await expect(page.getByText(player.email)).toBeVisible()
  recovered = true
  await page.route('**/v1/player/scanner?*', (r) =>
    r.fulfill({ json: scannerState({ active: receipt(), dailyRemaining: 4 }) }),
  )
  await page.getByRole('button', { name: 'SCAN', exact: true }).click()
  await expect(page.getByText('38%')).toBeVisible()
  await expect(page.getByText('KEEP WAITING')).toBeVisible()
  await expect(page.getByText(/Receipt not confirmed/)).toHaveCount(0)
  expect(checks).toBeGreaterThan(0)
  expect(attempts).toBe(1)
})

test('signing back in on the same browser restores the long wait without replaying a closed guide', mock, async ({
  page,
}) => {
  await camera(page, 'live')
  const id = randomUUID()
  const submissionId = randomUUID()
  const instances = new Set<string>()
  let signedIn = true
  await page.route('**/v1/player/session', (r) => {
    if (r.request().method() === 'DELETE') {
      signedIn = false
      return r.fulfill({ status: 204 })
    }
    return signedIn
      ? r.fulfill({ json: { player, sessionTag: 'test' } })
      : r.fulfill({ status: 401, json: { code: 'unauthorized' } })
  })
  await page.route('**/auth/challenges', (r) =>
    r.fulfill({ json: { challengeId: 'test', resendAfter: 60, expiresIn: 600 } }),
  )
  await page.route('**/auth/sessions', (r) => {
    signedIn = true
    return r.fulfill({ json: { player } })
  })
  await page.route('**/v1/player/scanner?*', (r) => {
    instances.add(new URL(r.request().url()).searchParams.get('instanceId')!)
    return r.fulfill({
      json: scannerState({
        active: {
          id,
          submissionId,
          status: 'queued',
          charged: 1,
          remaining: 4,
          receivedAt: '2026-12-14T12:00:00Z',
        },
        serverTime: '2026-12-14T12:01:30Z',
        dailyRemaining: 4,
      }),
    })
  })
  await page.route('**/' + id + '/photo?*', (r) => r.fulfill({ path: 'tests/fixtures/01D.png' }))
  await page.route('**/observations/' + id + '?*', (r) =>
    r.fulfill({
      json: {
        id,
        stage: 'identified',
        identification: {
          scientificName: 'Felis catus',
          commonName: { zh: '家猫', en: 'Domestic Cat' },
          traits: [{ zh: '白胸毛', en: 'White bib' }],
          guide: { zh: '白胸毛', en: 'White bib' },
        },
      },
    }),
  )
  await page.goto('/')
  // The first guide arrives after the timed options. It stays mounted while
  // the player checks the exits, and a closed guide never starts over.
  await expect(page.getByText('Felis catus')).toBeVisible()
  await page.getByText('Show all').click()
  await page.getByText('Wait options').click()
  await page.getByText('KEEP WAITING').click()
  await expect(page.getByText('Felis catus')).toBeVisible()
  await page.getByText('Close', { exact: true }).click()
  await expect(page.getByText('83%')).toBeVisible()
  await page.getByText('Wait options').click()
  await page.getByText('Profile', { exact: true }).click()
  await page.getByRole('button', { name: 'Sign out' }).click()
  await page.getByLabel('Email address').fill(player.email)
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: 'Email me a code' }).click()
  await page.getByLabel('Email code').fill('123456')
  await page.getByRole('button', { name: 'VERIFY EMAIL' }).click()
  await expect(page.getByText('83%')).toBeVisible()
  await page.getByText('KEEP WAITING').click()
  await expect(page.getByText('ASK DR. LIN')).toBeVisible()
  await expect(page.getByText('DR. LIN', { exact: true })).toHaveCount(0)
  expect([...instances]).toEqual([expect.stringMatching(/^[a-f0-9-]{36}$/)])
})

test('disconnect during PUT keeps the frozen frame and reconnect checks the slot without another upload', mock, async ({
  page,
  context,
}) => {
  await page.clock.install()
  await camera(page, 'live')
  let writes = 0
  let uploads = 0
  let offline = false
  await page.route('**/v1/player/scanner?*', (r) =>
    offline ? r.abort() : r.fulfill({ json: scannerState({}) }),
  )
  await page.route('**/v1/player/uploads', (r) =>
    r.fulfill({ json: { putUrl: 'http://127.0.0.1:3000/photo' } }),
  )
  await page.route('**/photo', async (r) => {
    uploads++
    offline = true
    await context.setOffline(true)
    await r.abort()
  })
  page.on('request', (r) => {
    if (r.url().endsWith('/observations')) writes++
  })
  await page.goto('/')
  await page.getByRole('button', { name: 'SCAN', exact: true }).click()
  await expect(page.getByText(/Connection lost/)).toBeVisible()
  await expect(page.getByRole('img', { name: 'Frozen photo' })).toBeVisible()
  await page.clock.fastForward(61000)
  await expect(page.getByText('12%')).toBeVisible()
  await page.getByText('Dex', { exact: true }).click()
  await page.getByRole('button', { name: 'SCAN', exact: true }).click()
  await expect(page.getByRole('button', { name: 'TRY AGAIN' })).toBeVisible()
  offline = false
  await context.setOffline(false)
  await expect(page.locator('video')).toBeVisible()
  expect(uploads).toBe(1)
  expect(writes).toBe(0)
})

async function pendingCard(
  page: Page,
  exhausted = false,
  restoring?: { id: string; submissionId: string; cardId: string; progress: Promise<void> },
  layers: Layers = {},
) {
  if (!restoring) await page.clock.install()
  await camera(page, 'live')
  const id = restoring?.id ?? randomUUID()
  const cardId = restoring?.cardId ?? randomUUID()
  const art = await sharp('tests/fixtures/01D.png').resize(1024, 1024).png().toBuffer()
  const now = '2026-12-15T12:29:05Z'
  const active = {
    id,
    submissionId: restoring?.submissionId ?? randomUUID(),
    receivedAt: '2026-12-15T11:59:30Z',
    status: 'queued' as const,
    charged: 1 as const,
    remaining: exhausted ? 0 : 4,
  }
  let ended = false
  await page.route('**/v1/player/scanner?*', (r) =>
    r.fulfill({
      json: scannerState({
        active: ended ? null : active,
        serverTime: now,
        dailyRemaining: active.remaining,
        used: exhausted ? 5 : 1,
        restriction: exhausted ? 'exhausted' : null,
      }),
    }),
  )
  await page.route('**/' + id + '/photo?*', (r) => r.fulfill({ path: 'tests/fixtures/01D.png' }))
  await page.route('**/' + id + '/illustration?*', (r) =>
    r.fulfill({ body: art, contentType: 'image/png' }),
  )
  await page.route('**/observations/' + id + '?*', async (r) => {
    await restoring?.progress
    return r.fulfill({
      json: {
        id,
        stage: 'identified',
        drawing: 'ready',
        cardId,
        identification: {
          scientificName: 'Felis catus',
          commonName: { zh: '家猫', en: 'Domestic Cat' },
          traits: [{ zh: '白胸毛', en: 'White bib' }],
          guide: { zh: '白胸毛', en: 'White bib' },
        },
      },
    })
  })
  await page.route('**/' + id + '/card?*', (r) =>
    r.fulfill({
      json: {
        ...layers,
        id: cardId,
        nickname: 'Scout',
        rarity: 'common',
        foundOn: '2026-12-15',
        createdAt: '2026-12-15T12:00:00Z',
        expiresAt: '2026-12-15T12:30:00Z',
        serverTime: now,
        stats: [58, 62, 44, 86, 65, 70],
        introduction: { zh: '家猫', en: 'Domestic Cat' },
        fact: { zh: '胡须', en: 'Whiskers' },
      },
    }),
  )
  const writes: string[] = []
  page.on('request', (r) => {
    if (r.method() === 'POST') writes.push(r.url())
  })
  await page.goto('/')
  return {
    writes,
    id,
    submissionId: active.submissionId,
    cardId,
    commit: () => {
      ended = true
    },
  }
}

for (const disconnect of [false, true])
  test(
    disconnect
      ? 'discard recovers on reconnect when the sender closes without a receipt'
      : 'discard hides a frozen photo in a restoring tab before the progress reply arrives',
    mock,
    async ({ page, context }) => {
      const source = await pendingCard(page)
      const other = await context.newPage()
      const { restored, photo } = await whileHeld(async (progress) => {
        const restored = await pendingCard(other, false, { ...source, progress })
        const photo = other.getByAltText('Frozen photo')
        await expect(photo).toBeVisible()
        await page.route('**/cards/' + source.cardId + '/discard', async (r) => {
          source.commit()
          restored.commit()
          await progress
          if (page.isClosed()) return
          return r.fulfill({
            json: {
              id: source.cardId,
              status: 'discarded',
              original: false,
              receipt: null,
              expiresAt: '2026-12-15T12:30:00Z',
              discardedAt: '2026-12-15T12:29:10Z',
            } satisfies Decision,
          })
        })
        await page.getByRole('button', { name: 'DISCARD', exact: true }).click()
        const sent = page.waitForRequest('**/cards/' + source.cardId + '/discard')
        await page.getByRole('dialog').getByText('Discard card', { exact: true }).click()
        await sent
        await expect(photo).toHaveCount(0)
        if (disconnect) {
          await context.setOffline(true)
          await other.waitForFunction(() => !navigator.onLine)
          await page.close()
          await context.setOffline(false)
        }
        return { restored, photo }
      })
      await expect(other.locator('video')).toBeVisible()
      await expect(photo).toHaveCount(0)
      expect(restored.writes).toEqual([])
    },
  )

for (const english of [true, false])
  test(
    'discard confirmation keeps the safe choice and separates repeated taps ' + (english ? 'en' : 'zh'),
    mock,
    async ({ page, context }) => {
      if (!english)
        await context.addCookies([{ name: 'darwindex_language', value: 'zh', url: 'http://127.0.0.1' }])
      const { writes } = await pendingCard(page)
      const entry = page.getByRole('button', { name: english ? 'DISCARD' : '丢弃', exact: true })
      const sheet = page.getByRole('dialog')
      const keep = sheet.getByRole('button', { name: english ? 'BACK TO CARD' : '返回卡片' })
      const confirm = sheet.getByRole('button', { name: english ? 'Discard card' : '丢弃卡片' })
      for (const [width, height, scale] of [
        [390, 884, 100],
        [320, 568, 125],
        [640, 320, 125],
      ] as const) {
        await page.setViewportSize({ width, height })
        await page.evaluate((n) => (document.documentElement.style.fontSize = n + '%'), scale)
        await expect(entry).toBeInViewport({ ratio: 1 })
        const box = (await entry.boundingBox())!
        await entry.click()
        await expect(keep).toBeFocused()
        await expect(sheet.getByText(/Felis catus/)).toBeVisible()
        await expect(sheet.getByText(/won’t be refunded|不返还次数/)).toBeVisible()
        await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
        await expect(sheet).toBeVisible()
        await confirm.scrollIntoViewIfNeeded()
        await expect(confirm).toBeInViewport({ ratio: 1 })
        const hit = (await confirm.boundingBox())!
        expect(
          hit.y + hit.height <= box.y ||
            hit.y >= box.y + box.height ||
            hit.x + hit.width <= box.x ||
            hit.x >= box.x + box.width,
        ).toBe(true)
        expect((await keep.boundingBox())!.y).toBeLessThan(hit.y)
        await keep.click()
        await expect(sheet).toHaveCount(0)
        await expect(entry).toBeEnabled()
        await expect(entry).toBeFocused()
        await page.keyboard.press('Enter')
        await expect(keep).toBeFocused()
        await expect(keep).toBeInViewport({ ratio: 1 })
        await page.keyboard.press('Escape')
        await expect(entry).toBeFocused()
      }
      await entry.click()
      await page.clock.fastForward(10000)
      await expect(sheet.getByText(/00:4[0-5]/)).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(entry).toBeVisible()
      await expect(page.getByText(/00:4[0-5]/)).toBeVisible()
      expect(writes).toEqual([])
    },
  )

test('discard waits for explicit confirmation, recovers a lost reply and returns to the final summary', mock, async ({
  page,
}) => {
  const { cardId, writes, commit } = await pendingCard(page, true)
  const sheet = await whileHeld(async (wait) => {
    let requestId = ''
    const path = '**/v1/player/cards/' + cardId
    await page.route(path + '/discard', async (r) => {
      const body = r.request().postDataJSON()
      expect(body.confirmed).toBe(true)
      requestId = body.requestId
      await wait
      commit()
      await r.abort()
    })
    await page.route(path + '?*', (r) => {
      expect(new URL(r.request().url()).searchParams.get('requestId')).toBe(requestId)
      return r.fulfill({
        json: {
          id: cardId,
          status: 'discarded',
          receipt: null,
          original: false,
          discardedAt: '2026-12-15T12:29:10Z',
          expiresAt: '2026-12-15T12:30:00Z',
        } satisfies Decision,
      })
    })
    await page.getByRole('button', { name: 'DISCARD', exact: true }).click()
    const sheet = page.getByRole('dialog')
    await sheet.getByText('Discard card', { exact: true }).click()
    await expect(sheet.locator('button:disabled')).toHaveCount(2)
    await page.keyboard.press('Escape')
    await expect(sheet).toBeVisible()
    await expect.poll(() => writes.length).toBe(1)
    return sheet
  })
  await expect(page.getByText('All scans used')).toBeVisible()
  await expect(sheet).toHaveCount(0)
  expect(writes).toHaveLength(1)
})

test('collection at expiry closes a stale discard prompt without deleting the card', mock, async ({
  page,
}) => {
  const { cardId, writes } = await pendingCard(page)
  await page.route('**/v1/player/cards/' + cardId + '?*', (r) =>
    r.fulfill({
      json: {
        id: cardId,
        status: 'collected',
        original: false,
        expiresAt: '2026-12-15T12:30:00Z',
        receipt: {
          copies: 1,
          method: 'automatic',
          collectedAt: '2026-12-15T12:30:00Z',
          gameDay: '2026-12-15',
          commonName: { zh: '家猫', en: 'Domestic Cat' },
          rarity: 'common',
          dailyXp: 10,
          firstXp: 50,
          level: 1,
          levelUp: false,
          progress: 60,
          nextLevelXp: 100,
          totalXp: 60,
          collectedSpecies: 1,
          openSpecies: 1,
        },
      } satisfies Decision,
    }),
  )
  await page.getByRole('button', { name: 'DISCARD', exact: true }).click()
  await page.clock.fastForward(56000)
  await expect(page.getByText('MY CARD')).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'DISCARD' })).toHaveCount(0)
  expect(writes).toEqual([])
})

for (const first of [true, false]) {
  test(
    'growth shows a single manual upgrade ' +
      (first ? 'with first discovery' : 'for a repeat collection'),
    mock,
    async ({ page }) => {
      const { cardId, commit, writes } = await pendingCard(page)
      await page.route('**/cards/' + cardId + '/save', (r) => {
        commit()
        return r.fulfill({
          json: {
            id: cardId,
            status: 'collected',
            original: true,
            expiresAt: '2026-12-15T12:30:00Z',
            receipt: {
              method: 'manual',
              collectedAt: '2026-12-15T12:29:10Z',
              gameDay: '2026-12-15',
              commonName: { zh: '家猫', en: 'Domestic Cat' },
              rarity: 'common',
              dailyXp: 10,
              firstXp: first ? 50 : 0,
              level: 2,
              levelUp: true,
              progress: first ? 20 : 0,
              nextLevelXp: 200,
              totalXp: first ? 120 : 100,
              copies: first ? 1 : 2,
              collectedSpecies: 2,
              openSpecies: 36,
            },
          } satisfies Decision,
        })
      })
      await page.getByRole('button', { name: 'SAVE TO DEX' }).click()
      await expect(page.locator('header')).toHaveText(first ? 'FIRST DISCOVERY' : 'LEVEL UP')
      await expect(page.getByText('LEVEL 2!')).toBeVisible()
      await expect(page.getByText(first ? '+60 XP' : '+10 XP')).toBeVisible()
      await expect(page.getByText(first ? '20 / 200 XP' : '0 / 200 XP')).toBeVisible()
      await expect(page.getByText('2/36')).toBeVisible()
      await page.getByRole('button', { name: 'CONTINUE' }).click()
      await expect(page.locator('video')).toBeVisible()
      await page.reload()
      await expect(page.locator('video')).toBeVisible()
      expect(writes).toHaveLength(1)
    },
  )
}

test('card details recheck pending photo access for every visit and drop a revoked viewer', mock, async ({
  page,
}) => {
  const { id, writes } = await pendingCard(page)
  const opener = page.getByText('View original photo')
  const panel = page.getByRole('dialog')
  await expect(opener).toBeVisible()
  let opens = 0
  await page.route('**/observations/' + id + '/photo?*', (route) => {
    opens++
    return opens === 1
      ? route.fulfill({ path: 'tests/fixtures/01D.png' })
      : route.fulfill({ status: 403, json: { code: 'forbidden', retryable: false } })
  })
  await opener.click()
  await expect(panel.locator('img')).toBeVisible()
  expect(opens).toBe(1)
  await panel.getByRole('button', { name: 'PIXEL ART' }).click()
  await expect(panel.getByText('1/2')).toBeVisible()
  await panel.getByRole('button', { name: 'ORIGINAL' }).click()
  await expect(page.getByLabel('Email address')).toBeEnabled()
  await expect(panel).toHaveCount(0)
  expect(opens).toBe(2)
  expect(writes).toEqual([])
})

test('card details keep pending controls separate and replay only the stored individual guide', mock, async ({
  page,
}) => {
  const { writes } = await pendingCard(page)
  await expect(page.getByText('OVR 64')).toBeVisible()
  const radar = page.getByRole('img', { name: 'HP 58, PWR 62, DEF 44, MOB 86, INT 65, STL 70' })
  await expect(radar).toBeVisible()
  await expect(radar.locator('line')).toHaveCount(6)
  await expect(radar.locator('polygon')).toHaveCount(4)
  await expect(page.getByRole('button', { name: /Previous card|Next card|SHARE|More/ })).toHaveCount(0)
  await expect(page.getByText(/Collected once|Collected .* times/)).toHaveCount(0)
  const fact = page.getByRole('button', { name: /Whiskers.*Ask Dr. Lin/ })
  const panel = page.getByRole('dialog')
  for (let i = 0; i < 2; i++) {
    await fact.click({ position: { x: 8, y: 12 } })
    await panel.getByText('Show all', { exact: true }).click()
    await expect(panel.getByRole('button', { name: 'White bib', exact: true })).toBeVisible()
    await panel.getByRole('button', { name: 'Close', exact: true }).click()
    await expect(fact).toBeFocused()
  }
  expect(writes).toEqual([])
})

test('card details can only reopen the same original after an automatic save releases the slot', mock, async ({
  page,
}) => {
  const { id, cardId, writes } = await pendingCard(page)
  const original = page.getByText('View original photo')
  await expect(original).toBeVisible()
  await page.route('**/observations/' + id + '/photo?*', (r) =>
    r.fulfill({ status: 404, json: { code: 'not_found', retryable: false } }),
  )
  const attempts: string[] = []
  await page.route('**/cards/*/original', (r) => {
    attempts.push(new URL(r.request().url()).pathname)
    if (attempts.length === 1) return r.abort()
    return r.fulfill({ path: 'tests/fixtures/01D.png' })
  })
  await original.click()
  const viewer = page.getByRole('dialog')
  await expect(viewer.locator('img')).toHaveCount(0)
  await viewer.getByRole('button', { name: 'Original unavailable. Retry' }).click()
  await expect(viewer.locator('img')).toBeVisible()
  expect(attempts).toEqual(Array(2).fill('/v1/player/cards/' + cardId + '/original'))
  expect(writes).toEqual([])
})

test('card details release the visible original when a foreground permission check fails', mock, async ({
  page,
}) => {
  const { id } = await pendingCard(page)
  const original = page.getByText('View original photo')
  await expect(original).toBeVisible()
  await original.click()
  const viewer = page.getByRole('dialog')
  await expect(viewer.locator('img')).toBeVisible()
  const old = await viewer.locator('img').getAttribute('src')
  expect(old).toMatch(/^blob:/)
  await page.route('**/observations/' + id + '/photo?*', (r) => {
    expect(new URL(r.request().url()).searchParams.get('verify')).toBe('1')
    return r.fulfill({ status: 401, json: { code: 'unauthorized', retryable: false } })
  })
  await page.clock.fastForward(11000)
  await expect(page.getByLabel('Email address')).toBeEnabled()
  await expect(viewer).toHaveCount(0)
  await expect
    .poll(() =>
      page.evaluate(
        async (url) =>
          fetch(url).then(
            () => true,
            () => false,
          ),
        old!,
      ),
    )
    .toBe(false)
})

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
  await page.clock.fastForward(56000)
  await expect(panel).toContainText('Collected 2 times')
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
