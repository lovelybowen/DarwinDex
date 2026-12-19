import { expect, test } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { adminCode } from '../../helpers/mail'

test.use({ baseURL: 'http://127.0.0.1:3048', viewport: { width: 1440, height: 960 } })
test('A103 and A104 preserve namesake filters through the read-only Dex and source scan', async ({
  page,
}) => {
  const { localSql } = await import('../../fixtures/services')
  const { collectedCard } = await import('../../fixtures/collection')
  const { player } = await import('../../fixtures/player')
  const p = player()
  const other = player()
  const email = randomUUID() + '@example.test'
  const name = 'Sam' + randomUUID().slice(0, 6)
  localSql(
    `insert into public.admin_grants(email) values(:'email');
    update public.players set nickname=:'name' where id in (:'owner',:'other')`,
    { email, name, owner: p.id, other: other.id },
  )
  const automatic = collectedCard(p, {
    rarity: 'epic',
    deadline: new Date(Date.now() - 60000).toISOString(),
  })
  const manual = collectedCard(p)
  const scan = localSql("select observation_id from public.player_cards where id=:'id'", {
    id: automatic,
  })
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await page.goto('/')
  await page.getByLabel('Administrator email').fill(email)
  await button('Send code').click()
  await expect(page.getByLabel('Email code')).toBeVisible()
  await page.getByLabel('Email code').fill(await adminCode(email))
  await button('Verify and sign in').click()
  await button('Users').click()
  const search = page.getByRole('searchbox')
  await search.fill(name + 'missing')
  await expect(page.getByText(/No users found/)).toBeVisible()
  await search.fill(other.id)
  await expect(page.getByText(other.id + '@example.test', { exact: false })).toBeVisible()
  await search.fill(p.id + '@example.test')
  await expect(page.getByText(p.id + '@example.test', { exact: false })).toBeVisible()
  await search.fill(name)
  await page.getByLabel('Access', { exact: true }).selectOption('active')
  await page.getByLabel('Joined', { exact: true }).selectOption('7')
  await expect(page.getByRole('button', { name: 'View', exact: true })).toHaveCount(2)
  await page
    .getByRole('row')
    .filter({ hasText: p.id + '@example.test' })
    .getByRole('button')
    .click()
  await button('View Dex').click()
  await expect(button(manual.slice(0, 8))).toHaveAttribute('aria-pressed', 'true')
  await button(automatic.slice(0, 8)).click()
  await expect(page.getByText('Epic', { exact: true })).toBeVisible()
  await button(scan.slice(0, 8)).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText(scan)
  await expect(dialog).toContainText(automatic)
  await expect(dialog).toContainText('Automatic')
  await page.keyboard.press('Escape')
  await expect(button(scan.slice(0, 8))).toBeFocused()
  await button(scan.slice(0, 8)).click()
  await button('Inspect scan').click()
  await expect(page.getByText('Saved automatically')).toBeVisible()
  await button('Back to source').click()
  await expect(button(automatic.slice(0, 8))).toHaveAttribute('aria-pressed', 'true')
  await button('Back to user').click()
  await page.locator('header').getByRole('button', { name: 'Users' }).click()
  await expect(search).toHaveValue(name)
  await expect(page.getByLabel('Access', { exact: true })).toHaveValue('active')
  await expect(page.getByLabel('Joined', { exact: true })).toHaveValue('7')
  await expect(page.getByRole('button', { name: 'View', exact: true })).toHaveCount(2)
  await page
    .getByRole('row')
    .filter({ hasText: p.id + '@example.test' })
    .getByRole('button')
    .click()
  await button('View scan').first().click()
  await button('Inspect scan').click()
  await page.locator('aside').getByRole('button', { name: 'Users' }).click()
  await expect(search).toHaveValue(name)
  await expect(button('View')).toHaveCount(2)
  localSql("delete from public.admin_grants where email=:'email'", { email })
  await expect(page.getByText('Access no longer available')).toBeVisible()
  await expect(page.getByText(name)).toHaveCount(0)
})

test('A106 keeps filters and A107 audits original reads and rejects the discarded image', async ({
  page,
}) => {
  const { localSql } = await import('../../fixtures/services')
  const { readyCard } = await import('../../fixtures/player')
  const { p, observation, discard } = await readyCard()
  const email = randomUUID() + '@example.test'
  localSql("insert into public.admin_grants(email) values(:'email')", { email })
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await page.goto('/')
  await page.getByLabel('Administrator email').fill(email)
  await button('Send code').click()
  await expect(page.getByLabel('Email code')).toBeVisible()
  await page.getByLabel('Email code').fill(await adminCode(email))
  await button('Verify and sign in').click()
  await button('Scans').click()
  const search = page.getByRole('searchbox')
  await search.fill(p.id)
  const outcome = page.getByLabel('Outcome', { exact: true })
  await outcome.selectOption('pending')
  await button('Inspect').click()
  const photo = page.getByRole('img', { name: 'Original photo' })
  await expect(photo).toHaveJSProperty('complete', true)
  expect(await photo.evaluate((image) => (image as HTMLImageElement).naturalWidth)).toBeGreaterThan(0)
  expect(
    localSql("select result from public.original_views where observation_id=:'id'", { id: observation }),
  ).toBe('viewed')
  await expect(page.getByText(/Under review · held/)).toBeVisible()
  await expect(page.getByText(/s · Under review$/)).toHaveCount(2)
  await button('Back to scans').click()
  await expect(search).toHaveValue(p.id)
  await expect(outcome).toHaveValue('pending')
  await expect(button('Inspect')).toBeVisible()
  await discard()
  await button('Inspect').click()
  await expect(page.getByText(/Discarded. The card/)).toBeVisible()
  await expect(photo).toHaveCount(0)
  await page.getByLabel('Switch to Chinese').click()
  await expect(page.getByText(/玩家已丢弃/)).toBeVisible()
  await button('返回扫描').click()
  await expect(page.getByText(/没有符合条件的扫描/)).toBeVisible()
  const response = page.waitForResponse(
    (r) => r.url().endsWith('/v1/admin/budgets') && r.request().method() === 'GET',
  )
  await button('用量与预算').click()
  const { scan } = await (await response).json()
  await page.setViewportSize({ width: 800, height: 420 })
  await page.addStyleTag({ content: 'html{font-size:125%}' })
  await expect(page.getByRole('columnheader', { name: '预留调用' })).toBeVisible()
  await expect(page.getByRole('columnheader', { name: '待核对调用' })).toBeVisible()
  await page.getByRole('columnheader', { name: '待核对调用' }).scrollIntoViewIfNeeded()
  await expect(page.getByRole('columnheader', { name: '待核对调用' })).toBeInViewport()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(800)
  expect(scan.ledger.length).toBeGreaterThan(0)
  for (const step of scan.ledger) {
    const row = page
      .getByRole('row')
      .filter({ hasText: step.step === 'identification' ? '识别' : '个体插画' })
    await expect(row.getByRole('cell').nth(4)).toHaveText(String(step.reserved))
    await expect(row.getByRole('cell').nth(5)).toHaveText(String(step.unknown))
  }
})
