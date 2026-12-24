import { expect, test, type Page } from '@playwright/test'
import { balance, defaultProfile, summary } from '../../fixtures/growth'

async function openProfile(page: Page) {
  const player = {
    id: 'one',
    nickname: 'Sam',
    email: 'player@example.test',
    timeZone: 'UTC',
    avatar: 'fox',
  }
  await page.route('**/v1/player/scan-balance', (r) => r.fulfill({ json: balance }))
  await page.route('**/v1/player/profile', (r) => r.fulfill({ json: defaultProfile }))
  await page.route('**/v1/player/session', (r) => r.fulfill({ json: { player } }))
  await page.route('**/v1/player/scanner?*', (r) =>
    r.fulfill({
      json: {
        allowance: 5,
        remaining: 0,
        active: null,
        restriction: 'exhausted',
        resetAt: summary.resetAt,
        serverTime: summary.serverTime,
      },
    }),
  )
  await page.goto('/')
  await page.getByRole('button', { name: 'PROFILE', exact: true }).click()
}

test.use({ timezoneId: 'Pacific/Honolulu', locale: 'en-US' })

test('growth shows the account calendar, progress and remaining XP across both languages', async ({
  page,
}) => {
  await page.route('**/v1/player/growth', (r) => {
    expect(r.request().headers()['x-player-id']).toBe('one')
    return r.fulfill({ json: summary })
  })
  await openProfile(page)
  await expect(page.getByRole('button', { name: /Edit nickname/ })).toBeVisible()
  await expect(page.getByRole('button', { name: /Species|Rare|Cards|Edit profile/ })).toHaveCount(0)
  await expect(page.locator('time')).toHaveCount(0)
  await page.getByRole('button', { name: /Edit nickname/ }).click()
  await expect(page.locator('time[datetime="2026-12-10"]')).toBeVisible()
  await page.getByRole('button', { name: 'Close' }).click()
  for (const english of [true, false]) {
    if (!english) {
      await page.getByRole('button', { name: /Language/ }).click()
      await page.getByRole('dialog').getByRole('button', { name: '简体中文' }).click()
    }
    for (const [width, height] of [
      [320, 568],
      [640, 320],
    ] as const) {
      await page.setViewportSize({ width, height })
      await page.evaluate(() => (document.documentElement.style.fontSize = '125%'))
      const trigger = page.getByRole('button', { name: /90 \/ 200 XP/ })
      await trigger.focus()
      await page.keyboard.press('Enter')
      const dialog = page.getByRole('dialog')
      await expect(dialog).toContainText('190 XP')
      await expect(dialog).toContainText('110 XP')
      await expect(dialog).toContainText('50 XP')
      await expect(dialog.locator('dt')).toHaveText(
        english
          ? ['Common', 'Uncommon', 'Rare', 'Epic', 'Legendary']
          : ['普通', '不常见', '稀有', '史诗', '传说'],
      )
      await expect(dialog.locator('dd')).toHaveText(['+10 XP', '+20 XP', '+40 XP', '+80 XP', '+150 XP'])
      const close = dialog.getByRole('button', { name: english ? 'Close' : '关闭' })
      const position = await close.boundingBox()
      await dialog.locator('dd').last().scrollIntoViewIfNeeded()
      await expect(dialog.locator('dd').last()).toBeInViewport()
      expect(await close.boundingBox()).toEqual(position)
      await expect(dialog.getByRole('button')).toBeFocused()
      await expect(dialog.getByRole('button')).toBeInViewport({ ratio: 1 })
      await page.keyboard.press('Escape')
      await expect(trigger).toBeFocused()
      const streak = page.getByRole('button', { name: /Streak|连续探索/ })
      await streak.click()
      await expect(dialog).toHaveAccessibleName(english ? 'Exploration streak' : '连续探索')
      await expect(dialog.locator('li[aria-current="date"] b')).toHaveText('15')
      await expect(dialog.getByRole('status')).toHaveText(
        english ? 'Exploration complete for today!' : '今天已完成探索！',
      )
      await expect(page.getByRole('heading', { name: /4 days in a row|连续探索 4 天/ })).toBeVisible()
      await expect(page.getByText(english ? '9 days' : '9 天')).toBeVisible()
      await expect(page.locator('time')).toHaveCount(7)
      await expect(page.locator('time').first()).toHaveText(english ? 'W' : '三')
      await expect(page.locator('time').last()).toHaveAttribute('datetime', '2026-12-15')
      await expect(
        page.locator('li').getByRole('img', { name: english ? 'Explored' : '已探索', exact: true }),
      ).toHaveCount(4)
      await expect(page.locator('main')).toHaveJSProperty(
        'scrollWidth',
        await page.locator('main').evaluate((el) => el.clientWidth),
      )
      await expect(close).toBeInViewport({ ratio: 1 })
      await close.click()
      await expect(streak).toBeFocused()
    }
  }
})

test('growth refreshes at the original auto-save deadline without replaying an upgrade', async ({
  page,
}) => {
  await page.clock.install()
  let due = false
  await page.route('**/v1/player/growth', (r) =>
    r.fulfill({
      json: due
        ? { ...summary, level: 3, totalXp: 300, progress: 0, nextLevelXp: 300 }
        : { ...summary, unread: false, nextDeadline: '2026-12-15T10:00:15Z' },
    }),
  )
  await openProfile(page)
  await page.getByRole('button', { name: /90 \/ 200 XP/ }).click()
  due = true
  await page.clock.fastForward(16000)
  await expect(page.getByRole('dialog')).toContainText('0 / 300 XP')
  await page.getByRole('button', { name: 'Close' }).click()
  await expect(page.locator('header')).toHaveText('PROFILE')
  await expect(page.getByText(/FIRST DISCOVERY|LEVEL UP|CONTINUE/)).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'DEX', exact: true })).toHaveAttribute(
    'aria-description',
    'New collection',
  )
})

test('growth retries an unavailable read and conceals the old account after revocation', async ({
  page,
}) => {
  await page.route('**/v1/player/growth', (r) => r.abort())
  await openProfile(page)
  await expect(page.getByText('Could not load your progress.')).toBeVisible()
  const retry = page.getByRole('button', { name: 'Retry' })
  const box = await retry.boundingBox()
  expect(Math.min(box!.width, box!.height)).toBeGreaterThanOrEqual(44)
  await page.route('**/v1/player/growth', (r) => r.fulfill({ json: summary }))
  await retry.click()
  await expect(page.getByRole('button', { name: /90 \/ 200 XP/ })).toBeVisible()
  await page.route('**/v1/player/growth', (r) =>
    r.fulfill({ status: 403, json: { code: 'forbidden', retryable: false } }),
  )
  await page.getByRole('button', { name: 'PROFILE', exact: true }).click()
  await expect(page.getByLabel('Email', { exact: true })).toBeEnabled()
  await expect(page.getByRole('button', { name: /90 \/ 200 XP/ })).toHaveCount(0)
})

test('growth picks up an auto-save from another device while the streak is open', async ({ page }) => {
  await page.clock.install()
  let committed = false
  await page.route('**/v1/player/growth', (r) =>
    r.fulfill({
      json: committed
        ? summary
        : {
            ...summary,
            level: 1,
            totalXp: 90,
            progress: 90,
            nextLevelXp: 100,
            unread: false,
            cards: 3,
            species: 1,
            streak: 3,
            days: summary.days.map((d, i) => ({ ...d, explored: i >= 3 && i < 6 })),
          },
    }),
  )
  await openProfile(page)
  await page.getByRole('button', { name: /Streak/ }).click()
  await expect(page.getByRole('heading', { name: '3 days in a row' })).toBeVisible()
  const status = page.getByRole('dialog').getByRole('status')
  await expect(status).toContainText('keep your streak going')
  committed = true
  await page.clock.fastForward(61000)
  await expect(status).toContainText('complete for today')
  await expect(page.getByRole('heading', { name: '4 days in a row' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('button', { name: /90 \/ 200 XP/ })).toBeVisible()
  await expect(page.getByRole('button', { name: 'DEX', exact: true })).toHaveAttribute(
    'aria-description',
    'New collection',
  )
})

test('growth retry target meets the touch minimum in Chinese and the profile key reflects a pending logout', async ({
  page,
}) => {
  await page.route('**/v1/player/growth', (r) => r.abort())
  await openProfile(page)
  await page.getByRole('button', { name: /Language/ }).click()
  await page.getByRole('dialog').getByRole('button', { name: '简体中文' }).click()
  const retry = page.getByRole('button', { name: '重试' })
  await expect(retry).toBeVisible()
  const box = await retry.boundingBox()
  expect(Math.min(box!.width, box!.height)).toBeGreaterThanOrEqual(44)
  let finish!: () => void
  const pending = new Promise<void>((resolve) => {
    finish = resolve
  })
  await page.route('**/v1/player/session', async (r) => {
    await pending
    return r.fulfill({ status: 204 })
  })
  await page.getByRole('button', { name: '退出登录' }).click()
  await page.getByRole('dialog').getByRole('button', { name: '退出登录' }).click()
  const profile = page.getByRole('button', { name: '档案' })
  await expect(profile).toBeDisabled()
  expect(await profile.evaluate((el) => getComputedStyle(el).backgroundImage)).toEqual('none')
  finish()
})
