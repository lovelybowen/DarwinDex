import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'
import { camera } from '../../../helpers/camera'
import { playerCode } from '../../../helpers/mail'

for (const lost of [false, true])
  test(
    lost
      ? 'one SCAN freezes the camera and recovers a lost receipt without a second upload'
      : 'one SCAN shows the guide before the pending card, which can reopen the same guide',
    async ({ page }) => {
      const { localSql } = await import('../../../fixtures/services')
      const email = randomUUID() + '@example.test'
      localSql("insert into public.player_admissions(email) values (:'email')", { email })
      await camera(page, 'live')
      await page.unroute('**/v1/player/session')
      await page.unroute('**/v1/player/scan-balance')
      await page.unroute('**/v1/player/dex*')
      await page.unroute('**/v1/player/growth')
      await page.unroute('**/v1/player/profile')
      await page.unroute('**/v1/player/scanner?*')
      await page.goto('/')
      await page.getByLabel('Email', { exact: true }).fill(email)
      await page.getByRole('checkbox').check()
      await page.getByRole('button', { name: 'Email me a code' }).click()
      await expect(page.getByLabel('Digit 1 of 6')).toBeVisible()
      await page.getByLabel('Digit 1 of 6').fill(await playerCode(email))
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
        await expect(opened.getByRole('img')).toBeVisible()
        await expect(opened).toHaveText('CLOSE')
        await opened.getByRole('button', { name: 'CLOSE', exact: true }).click()
        await page.getByText('Ask Dr. Lin').click()
        const guide = page.getByRole('region', { name: 'Dr. Lin' })
        await expect(guide.getByText(/Can you spot the M/)).toBeVisible()
        await page.keyboard.press('Escape')
        await expect(guide).toHaveCount(0)
      }
      await page.reload()
      await expect(page.getByText('100%')).toBeVisible()
      await expect(page.getByText('DR. LIN', { exact: true })).toHaveCount(0)
      await expect(page.locator('video')).toHaveCount(0)
      expect(uploads).toBe(1)
      let writes = 0
      const attempts: string[] = []
      const checks: (string | null)[] = []
      page.on('request', (request) => {
        const url = new URL(request.url())
        if (!url.pathname.startsWith('/v1/player/cards/')) return
        if (request.method() === 'POST' && url.pathname.endsWith('/save'))
          attempts.push(request.postDataJSON().requestId)
        if (request.method() === 'GET' && url.searchParams.has('requestId'))
          checks.push(url.searchParams.get('requestId'))
      })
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
      const save = page.getByRole('button', { name: lost ? 'RETRY SAVE' : 'SAVE TO DEX' })
      await save.evaluate((btn) => {
        const button = btn as HTMLButtonElement
        button.click()
        button.click()
      })
      if (lost) {
        await expect.poll(() => checks).toHaveLength(3)
        await expect(page.locator('nav').getByRole('alert')).toHaveText('UNCONFIRMED')
        await page.reload()
      }
      await expect(page.getByRole('heading', { name: 'NEW SPECIES!' })).toBeVisible()
      await expect(page.getByText('+60 XP')).toBeVisible()
      await expect(page.getByText('60 / 100 XP')).toBeVisible()
      expect(writes).toBe(1)
      const [requestId] = attempts
      expect(requestId).toBeTruthy()
      expect(attempts).toEqual(lost ? [requestId, requestId] : [requestId])
      expect(checks).toEqual(lost ? Array(4).fill(requestId) : [])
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
        await expect(page.getByRole('dialog').getByText('40 XP', { exact: true })).toBeVisible()
        await page.getByRole('button', { name: 'Close' }).click()
        await page.getByRole('button', { name: /Streak.*1 day/ }).click()
        await expect(page.getByRole('heading', { name: '1 day in a row' })).toBeVisible()
        await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click()
        await page.getByRole('button', { name: /Edit nickname/ }).click()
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
        await page.getByRole('button', { name: 'DEX', exact: true }).click()
        await page.getByRole('button', { name: 'Filters', exact: true }).click()
        const panel = page.getByRole('dialog', { name: 'Filters' })
        await panel.getByRole('button', { name: 'Collected', exact: true }).click()
        await panel.getByRole('button', { name: 'APPLY' }).click()
        await page.getByRole('button', { name: 'Filters (1)' }).click()
        const filters = page.getByRole('dialog', { name: 'Filters' })
        await expect(filters.getByRole('button', { name: 'Collected', exact: true })).toHaveAttribute(
          'aria-pressed',
          'true',
        )
        await filters.getByRole('button', { name: 'Close' }).click()
      } else await page.getByRole('button', { name: 'DEX', exact: true }).click()
      const collected = page.locator('article').getByRole('button', { name: /Domestic cat/ })
      await expect(collected.getByText('NEW')).toBeVisible()
      await expect(collected.locator('img')).toHaveJSProperty('naturalWidth', 1024)
      const dex = page.getByRole('button', { name: 'DEX', exact: true })
      await expect(dex).toHaveAttribute('aria-description', 'New collection')
      await collected.click()
      await expect(page.getByText('1 CARD', { exact: true })).toBeVisible()
      if (!lost) await expect(page.getByText('New Scout', { exact: true })).toBeVisible()
      await expect(page.getByRole('button', { name: 'Next card' })).toHaveCount(0)
      await expect(dex).not.toHaveAttribute('aria-description', 'New collection')
      await dex.click()
      await expect(collected.locator('img')).toHaveJSProperty('naturalWidth', 1024)
      await expect(page.locator('article').getByText('NEW')).toHaveCount(0)
      await page.getByRole('button', { name: 'SCAN', exact: true }).click()
      await expect(dex).not.toHaveAttribute('aria-description', 'New collection')
      expect(writes).toBe(1)
    },
  )
