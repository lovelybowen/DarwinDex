import { expect, test } from '@playwright/test'
import type { components } from '@darwindex/contracts/player'
import { mock } from '../../../fixtures/camera'
import { pendingCard } from '../../../helpers/camera'
import { whileHeld } from '../../../helpers/concurrency'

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
            } satisfies components['schemas']['CardDecision'],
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
      const keep = sheet.getByRole('button', { name: english ? 'CANCEL' : '取消' })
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
        await expect(keep).toBeInViewport({ ratio: 1 })
        await expect(sheet.getByText(/Felis catus/)).toBeVisible()
        await expect(sheet).not.toContainText(/本次观察|observation|自动入鉴倒计时|Auto-save/i)
        await expect(sheet).not.toContainText(/永久删除|permanently deleted/i)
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
        expect((await keep.boundingBox())!.y).toBeGreaterThanOrEqual(hit.y + hit.height)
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
      await expect(sheet.getByText(/\d{2}:\d{2}/)).toHaveCount(0)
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
        } satisfies components['schemas']['CardDecision'],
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
      } satisfies components['schemas']['CardDecision'],
    }),
  )
  await page.getByRole('button', { name: 'DISCARD', exact: true }).click()
  await page.clock.fastForward(56000)
  await expect(page.getByText('MY CARD')).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'DISCARD' })).toHaveCount(0)
  expect(writes).toEqual([])
})
