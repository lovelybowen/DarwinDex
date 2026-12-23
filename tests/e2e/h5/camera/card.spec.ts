import { expect, test } from '@playwright/test'
import type { components } from '@darwindex/contracts/player'
import { mock, player } from '../../../fixtures/camera'
import { whileHeld } from '../../../helpers/concurrency'
import { pendingCard } from '../../../helpers/camera'

for (const [title, first, levelUp, progress, revoke, zeroBonus] of [
  ['deletion in another tab releases the discovery illustration', true, true, 20, 'tab'],
  ['deletion on another device releases the upgrade illustration', false, true, 0, 'device'],
  ['growth shows a single manual upgrade with first discovery', true, true, 20],
  ['first discovery still celebrates when its bonus is zero', true, false, 10, undefined, true],
  ['growth shows a single manual upgrade for a repeat collection', false, true, 0],
  ['a repeat manual save without an upgrade shows a temporary notice once', false, false, 10],
] as const) {
  test(title, mock, async ({ page }) => {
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
            firstXp: first && !zeroBonus ? 50 : 0,
            firstDiscovery: zeroBonus ? true : undefined,
            level: 2,
            levelUp,
            progress,
            nextLevelXp: 200,
            totalXp: 100 + progress,
            copies: first ? 1 : 2,
            collectedSpecies: 2,
            openSpecies: 36,
          },
        } satisfies components['schemas']['CardDecision'],
      })
    })
    if (!first && !levelUp) {
      await page.evaluate(() => {
        const camera = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices)
        navigator.mediaDevices.getUserMedia = async (constraints) => {
          await new Promise((resolve) => window.addEventListener('open-camera', resolve, { once: true }))
          return camera(constraints)
        }
      })
    }
    await page.getByRole('button', { name: 'SAVE TO DEX' }).click()
    const notice = page.getByText('Saved to Dex · Domestic Cat ×2 +10 XP')
    if (first || levelUp) {
      await expect(page.locator('header')).toHaveText(first ? 'FIRST DISCOVERY' : 'LEVEL UP')
      if (levelUp) await expect(page.getByText('LEVEL 2!')).toBeVisible()
      else await expect(page.getByText('LEVEL 2!')).toHaveCount(0)
      await expect(page.getByText(first && !zeroBonus ? '+60 XP' : '+10 XP')).toBeVisible()
      await expect(page.getByText(progress + ' / 200 XP')).toBeVisible()
      await expect(page.getByText('2/36')).toBeVisible()
      const proceed = page.getByRole('button', { name: 'CONTINUE' })
      if (!revoke) await proceed.click()
      else {
        const image = page.getByRole('img', { name: 'Domestic Cat' })
        await expect(image).toBeVisible()
        const url = await image.getAttribute('src')
        const announce = (id: string) =>
          page.evaluate(
            ({ owner, id }) => {
              const channel = new BroadcastChannel('scan.' + owner)
              channel.postMessage({ deleted: id })
              channel.close()
            },
            { owner: player.id, id },
          )
        await announce('another-card')
        await expect(proceed).toBeVisible()
        if (revoke === 'tab') await announce(cardId)
        else {
          await page.route('**/cards/' + cardId + '/original?verify=1', (route) =>
            route.fulfill({ status: 404, json: { code: 'not_found' } }),
          )
          await page.clock.fastForward(11000)
        }
        await expect(image).toHaveCount(0)
        await expect
          .poll(() =>
            page.evaluate(
              (src) =>
                fetch(src).then(
                  (r) => r.ok,
                  () => false,
                ),
              url!,
            ),
          )
          .toBe(false)
      }
    } else {
      await expect(notice).toBeVisible()
      await expect(page.locator('video')).toBeHidden()
      await page.evaluate(() => window.dispatchEvent(new Event('open-camera')))
      await expect(page.locator('video')).toBeVisible()
      await expect(notice).toBeVisible()
      await page.clock.fastForward(4100)
      await expect(notice).toHaveCount(0)
    }
    await expect(page.locator('video')).toBeVisible()
    await page.reload()
    await expect(page.locator('video')).toBeVisible()
    await expect(notice).toHaveCount(0)
    expect(writes).toHaveLength(1)
  })
}

test(
  'card details recheck pending photo access for every visit and drop a revoked viewer',
  mock,
  async ({ page }) => {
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
    await expect(panel).toHaveText('CLOSE')
    await panel.getByRole('button', { name: 'CLOSE' }).click()
    await expect(opener).toBeFocused()
    await opener.click()
    await expect(page.getByLabel('Email', { exact: true })).toBeEnabled()
    await expect(panel).toHaveCount(0)
    expect(opens).toBe(2)
    expect(writes).toEqual([])
  },
)

test(
  'card details keep pending controls separate and replay only the stored individual guide',
  mock,
  async ({ page }) => {
    const { writes } = await pendingCard(page)
    await expect(page.getByText('OVR 64')).toBeVisible()
    const radar = page.getByRole('img', { name: 'HP 58, PWR 62, DEF 44, MOB 86, INT 65, STL 70' })
    await expect(radar).toBeVisible()
    await expect(radar.locator('line')).toHaveCount(6)
    await expect(radar.locator('polygon')).toHaveCount(4)
    await expect(page.getByRole('button', { name: /Previous card|Next card|SHARE|More/ })).toHaveCount(0)
    await expect(page.getByText(/Collected once|Collected .* times/)).toHaveCount(0)
    const fact = page.getByRole('button', { name: /Whiskers.*Ask Dr. Lin/ })
    const panel = page.getByRole('region', { name: 'Dr. Lin' })
    for (let i = 0; i < 2; i++) {
      await fact.click({ position: { x: 8, y: 12 } })
      await expect(page.getByRole('dialog')).toHaveCount(0)
      await expect(panel).toBeInViewport()
      await expect(page.getByRole('button', { name: 'SAVE TO DEX' })).toBeEnabled()
      await expect(page.getByRole('button', { name: 'Whiskers', exact: true })).toHaveAttribute(
        'aria-expanded',
        'true',
      )
      await expect(panel.locator('img')).toHaveAttribute('src', '/lin.webp')
      await panel.getByText('Show all', { exact: true }).click()
      await expect(panel.getByRole('button', { name: 'White bib', exact: true })).toBeVisible()
      if (i) await page.keyboard.press('Escape')
      else await panel.getByRole('button', { name: 'Collapse' }).click()
      await expect(panel).toHaveCount(0)
      await expect(fact).toBeFocused()
    }
    expect(writes).toEqual([])
  },
)

test(
  'card details can only reopen the same original after an automatic save releases the slot',
  mock,
  async ({ page }) => {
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
  },
)

test(
  'card details release the visible original when a foreground permission check fails',
  mock,
  async ({ page }) => {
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
    await expect(page.getByLabel('Email', { exact: true })).toBeEnabled()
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
  },
)

test('preview uses the shared tracks while drawing and stays dismissible', mock, async ({ page }) => {
  await pendingCard(page)
  const preview = page.getByRole('button', { name: 'CARD', exact: true })
  const dialog = page.getByRole('dialog', { name: 'PREVIEW', exact: true })
  const loading = dialog.getByRole('status').filter({ hasText: 'Preparing your card…' })
  await whileHeld(async (release) => {
    await page.route('**/homepage.png', async (route) => {
      await release
      await route.continue()
    })
    await preview.click()
    await expect(loading).toBeVisible()
    const prints = loading.locator('svg')
    await expect(prints.first()).toBeVisible()
    await expect(prints.first()).toHaveCSS('animation-name', 'none')
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await expect(prints.first()).not.toHaveCSS('animation-name', 'none')
    await dialog.getByRole('button', { name: 'CLOSE PREVIEW' }).click()
    await expect(preview).toBeFocused()
    await preview.click()
    await expect(loading).toBeVisible()
  })
  await expect(dialog.locator('canvas')).toBeVisible()
  await expect(loading).toHaveCount(0)
})

test(
  'pending poster zooms without sharing and stays open through automatic collection',
  mock,
  async ({ page }) => {
    const { cardId, writes } = await pendingCard(page)
    await page.route('**/v1/player/cards/' + cardId + '?*', (r) =>
      r.fulfill({
        json: {
          id: cardId,
          original: false,
          status: 'collected',
          currentCopies: 1,
          receipt: { copies: 1, method: 'automatic' },
        },
      }),
    )
    const card = page.getByRole('button', { name: 'CARD', exact: true })
    await expect(card).toBeEnabled()
    await card.click()
    const modal = page.getByRole('dialog', { name: 'PREVIEW', exact: true })
    await expect(modal.locator('header')).toHaveText('PREVIEW')
    await expect(modal.locator('canvas')).toBeVisible()
    await expect(modal).not.toContainText('Save to your Dex to share this card.')
    await expect(modal.getByRole('button', { name: /SHARE|SAVE IMAGE/ })).toHaveCount(0)
    await page.setViewportSize({ width: 640, height: 320 })
    const zoom = modal.getByRole('button', { name: 'Zoom in' })
    await expect(modal.getByText('AUTO-SAVE IN')).toBeVisible()
    const width = await zoom.evaluate((el) => el.clientWidth)
    await zoom.click()
    const reset = modal.getByRole('button', { name: 'Reset zoom' })
    expect(await reset.evaluate((el) => el.clientWidth)).toBeGreaterThan(width)
    await reset.click()
    await page.setViewportSize({ width: 360, height: 740 })
    await modal.getByText('CLOSE PREVIEW').click()
    const reader = page.locator('main').first().locator(':scope > div')
    const offset = await reader.evaluate((el) => {
      el.scrollTop = el.scrollHeight
      return el.scrollTop
    })
    expect(offset).toBeGreaterThan(0)
    await card.click()
    await expect(modal.locator('canvas')).toBeVisible()
    await zoom.click()
    const canvas = modal.locator('canvas')
    await reset.evaluate((el) => el.parentElement!.scrollTo(90, 160))
    const region = await canvas.boundingBox()
    expect(region!.x).toBeLessThan(0)
    expect(region!.y).toBeLessThan(0)
    await page.clock.fastForward(56000)
    await expect(modal.getByText(/AUTO-SAVE|Checking collection/)).toHaveCount(0)
    await expect(modal.locator('canvas')).toBeVisible()
    await expect(reset).toBeVisible()
    expect(await canvas.boundingBox()).toEqual(region)
    await expect(modal.getByRole('button', { name: /SHARE|SAVE IMAGE/ })).toHaveCount(0)
    await modal.getByText('CLOSE PREVIEW').click()
    await expect(page.getByRole('button', { name: 'SHARE' })).toBeEnabled()
    expect(await reader.evaluate((el) => el.scrollTop)).toBe(offset)
    expect(writes).toEqual([])
  },
)

for (const [reader, entry] of [
  ['illustration', /PIXEL ART/],
  ['original', /View original photo/],
  ['guide', /Ask Dr. Lin/],
] as const) {
  test('automatic collection preserves the open ' + reader, mock, async ({ page }) => {
    const { id, cardId, writes, commit } = await pendingCard(page)
    const result = {
      id: cardId,
      original: false,
      status: 'collected',
      currentCopies: 2,
      receipt: { copies: 1, method: 'automatic', firstXp: 50, levelUp: true },
    }
    let checks = 0
    await page.route('**/v1/player/cards/' + cardId + '?*', (route) => {
      checks++
      if (reader === 'guide' && checks === 1)
        return route.fulfill({ json: { ...result, status: 'pending' } })
      if (reader === 'guide' && checks === 2) return route.fulfill({ json: { ...result, id } })
      commit()
      return route.fulfill({ json: result })
    })
    const actions = page.getByRole('button', { name: 'Card actions' })
    await expect(actions).toHaveCount(0)
    const opener = page.getByRole('button', { name: entry })
    await opener.click()
    const modal = page.getByRole('dialog')
    const guide = reader === 'guide'
    const readerPanel = guide ? page.getByRole('region', { name: 'Dr. Lin' }) : modal
    const content = guide ? readerPanel.getByRole('button', { name: 'White bib' }) : modal.locator('img')
    if (guide) await readerPanel.getByText('Show all').click()
    await expect(content).toBeVisible()
    const source = guide ? null : await content.getAttribute('src')
    if (reader === 'original') {
      await page.route('**/observations/' + id + '/photo?*', (route) =>
        route.fulfill({ status: 404, json: { code: 'not_found' } }),
      )
      await page.route('**/cards/' + cardId + '/original?verify=1', (route) =>
        route.fulfill({ status: 204 }),
      )
    }
    const readerPane = page.locator('main > div').first()
    const offset = await readerPane.evaluate((el) => el.scrollTop)
    await page.clock.fastForward(56000)
    const share = page.getByRole('button', { name: 'SHARE' })
    await expect.poll(() => checks).toBe(1)
    if (!guide) {
      await expect(page.locator('header').first()).toHaveText('MY CARD')
      await expect(content).toHaveAttribute('src', source!)
    }
    await expect(content).toBeVisible()
    if (guide) {
      await expect(page.getByText('Checking collection…')).toBeVisible()
      await expect(share).toHaveCount(0)
      await expect(page.getByRole('button', { name: 'SAVE TO DEX' })).toBeDisabled()
      await expect(page.getByRole('button', { name: 'DISCARD' })).toBeDisabled()
      await page.clock.fastForward(3500)
      await expect.poll(() => checks).toBe(2)
      await expect(share).toHaveCount(0)
      await page.clock.fastForward(3500)
    }
    await expect(page.locator('header').first()).toHaveText('MY CARD')
    await expect(content).toBeVisible()
    expect(await readerPane.evaluate((el) => el.scrollTop)).toBe(offset)
    await readerPanel.getByRole('button', { name: guide ? 'Collapse' : 'CLOSE' }).click()
    await expect(opener).toBeFocused()
    const afterClose = await readerPane.evaluate((el) => el.scrollTop)
    await expect(share).toBeEnabled()
    await expect(page.getByText('Collected 2 times')).toBeVisible()
    await actions.click()
    await modal.getByRole('button', { name: 'Delete card' }).click()
    await modal.getByRole('button', { name: 'KEEP CARD' }).click()
    await expect(page.getByRole('button', { name: /SAVE TO DEX|DISCARD/ })).toHaveCount(0)
    expect(await readerPane.evaluate((el) => el.scrollTop)).toBe(afterClose)
    await expect(modal).toHaveCount(0)
    await expect(page.getByText(/White bib/)).toHaveCount(1)
    await expect(page.getByRole('article').getByText('White bib')).toBeVisible()
    await share.click()
    await expect(modal.getByRole('button', { name: 'SAVE IMAGE' })).toBeVisible()
    await modal.getByText('Cancel').click()
    await page.reload()
    await expect(page.locator('video')).toBeVisible()
    await expect(page.getByText(/Saved to Dex|LEVEL UP|FIRST DISCOVERY/)).toHaveCount(0)
    expect(writes).toEqual([])
  })
}

test(
  'Chinese pending card keeps credit and date together and labels both image actions',
  mock,
  async ({ page, context }) => {
    await context.addCookies([{ name: 'darwindex_language', value: 'zh', url: 'http://127.0.0.1' }])
    await page.setViewportSize({ width: 412, height: 806 })
    await pendingCard(page)
    const original = page.getByRole('button', { name: '查看原图' })
    const preview = page.getByRole('button', { name: '预览', exact: true })
    await expect(original).toBeVisible()
    await expect(preview).toBeEnabled()
    await page.evaluate(() => document.fonts.ready)
    const date = page.locator('article time')
    const author = page.getByText('Scout', { exact: true })
    await expect(date).toHaveText('2026年12月15日')
    expect(Math.abs((await author.boundingBox())!.y - (await date.boundingBox())!.y)).toBeLessThan(4)
    for (const button of [original, preview]) {
      await expect(button).toHaveCSS('-webkit-tap-highlight-color', 'rgba(0, 0, 0, 0)')
    }
    const guideLink = page.getByText('请林博士讲解')
    for (const width of [320, 360, 412]) {
      await page.setViewportSize({ width, height: 806 })
      expect(
        await guideLink.evaluate((el) => {
          const range = document.createRange()
          range.selectNodeContents(el)
          const lines = range.getClientRects()
          return (
            lines.length === 1 && lines[0]!.right <= el.closest('button')!.getBoundingClientRect().right
          )
        }),
      ).toBe(true)
    }
    await guideLink.click()
    const guide = page.getByRole('region', { name: '林博士' })
    await guide.getByRole('button', { name: '显示全文' }).click()
    await guide.getByRole('button', { name: '收起' }).click()
    await preview.click()
    const poster = page.getByRole('dialog', { name: '预览', exact: true })
    await expect(poster.locator('header')).toHaveText('预览')
    await expect(poster.locator('canvas')).toBeVisible()
    await expect(poster).not.toContainText('入鉴后即可分享这张卡片')
    await poster.getByRole('button', { name: '关闭预览' }).click()
    await original.click()
    const photo = page.getByRole('dialog', { name: '原图' })
    await expect(photo.getByRole('img')).toBeVisible()
    await expect(photo).toHaveText('关闭')
    const close = photo.getByRole('button')
    await expect(close).toHaveAccessibleName('关闭')
    for (const [width, height] of [[320, 568], [640, 320]] as const) {
      await page.setViewportSize({ width, height })
      await expect(photo.getByRole('img')).toBeInViewport({ ratio: 1 })
      await expect(close).toBeInViewport({ ratio: 1 })
      expect(await photo.evaluate((el) => el.scrollHeight - el.clientHeight)).toBe(0)
    }
    await close.click()
    await expect(original).toBeFocused()
  },
)
