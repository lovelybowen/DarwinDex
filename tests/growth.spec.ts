import { expect, test, type Page } from '@playwright/test'
import { summary } from './growth'

async function openProfile(page: Page) {
  const player = {
    id: 'one',
    nickname: 'Sam',
    email: 'player@example.test',
    timeZone: 'UTC',
    avatar: 'fox',
  }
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
  await expect(page.getByText('Joined Dec 10, 2026')).toBeVisible()
  for (const english of [true, false]) {
    if (!english) await page.getByRole('button', { name: '简体中文' }).click()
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
      await expect(dialog).toContainText('10 · 20')
      await expect(dialog).toContainText('40 · 80 · 150')
      await expect(dialog.getByRole('button')).toBeFocused()
      await expect(dialog.getByRole('button')).toBeInViewport({ ratio: 1 })
      await page.keyboard.press('Escape')
      await expect(trigger).toBeFocused()
      await page.getByRole('button', { name: /Streak|连续探索/ }).click()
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
      await page.getByRole('button', { name: /BACK TO PROFILE|返回个人资料/ }).click()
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
  await page.getByRole('button', { name: 'CLOSE' }).click()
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
  await page.route('**/v1/player/growth', (r) => r.fulfill({ json: summary }))
  await page.route('**/v1/player/growth', (r) => r.abort(), { times: 1 })
  await openProfile(page)
  await expect(page.getByText('Could not load your progress.')).toBeVisible()
  await page.getByRole('button', { name: 'Retry' }).click()
  await expect(page.getByRole('button', { name: /90 \/ 200 XP/ })).toBeVisible()
  await page.route('**/v1/player/growth', (r) =>
    r.fulfill({ status: 403, json: { code: 'forbidden', retryable: false } }),
  )
  await page.getByRole('button', { name: 'PROFILE', exact: true }).click()
  await expect(page.getByLabel('Email address')).toBeEnabled()
  await expect(page.getByRole('button', { name: /90 \/ 200 XP/ })).toHaveCount(0)
})
