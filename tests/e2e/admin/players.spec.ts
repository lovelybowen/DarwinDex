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
    (r) => r.url().endsWith('/v1/admin/settings') && r.request().method() === 'GET',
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

test('A105 confirms a daily grant, recovers a lost receipt and requires a fresh reason', async ({
  page,
}) => {
  const { localSql } = await import('../../fixtures/services')
  const { collectedCard } = await import('../../fixtures/collection')
  const { player } = await import('../../fixtures/player')
  const p = player()
  const email = randomUUID() + '@example.test'
  localSql(
    "insert into public.admin_grants(email) values(:'email');update public.players set nickname='Sam',time_zone='Asia/Singapore' where id=:'id'",
    { email, id: p.id },
  )
  collectedCard(p)
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await page.goto('/')
  await page.getByLabel('Administrator email').fill(email)
  await button('Send code').click()
  await expect(page.getByLabel('Email code')).toBeVisible()
  await page.getByLabel('Email code').fill(await adminCode(email))
  await button('Verify and sign in').click()
  await button('Users').click()
  await page.getByRole('searchbox').fill(p.id)
  await page
    .getByRole('row')
    .filter({ hasText: p.id + '@example.test' })
    .getByRole('button')
    .click()
  const dialog = page.getByRole('dialog')
  const grant = button('Grant scans')
  await grant.click()
  await expect(button('Cancel')).toBeFocused()
  await expect(dialog).toContainText(p.id + '@example.test')
  await expect(dialog).toContainText(email)
  await expect(dialog).toContainText('16:00 UTC')
  await expect(page.getByLabel('New balance')).toHaveValue('6 scans')
  await button('Grant 2 scans').click()
  await expect(dialog.getByRole('alert')).toHaveText('Enter a reason for this grant.')
  await expect(button('Grant 2 scans')).toBeDisabled()
  const reason = page.getByLabel(/Reason · required/)
  await reason.fill('Service interruption confirmed during the field session.')
  const ids: string[] = []
  await page.route('**/players/' + p.id + '/grants', async (route) => {
    ids.push(route.request().postDataJSON().requestId)
    if (ids.length === 1) return route.abort()
    if (ids.length !== 2) return route.continue()
    const res = await route.fetch()
    expect(res.ok()).toBeTruthy()
    await route.abort()
  })
  await button('Grant 2 scans').click()
  await button('Check grant').click()
  await expect(button('Retry original grant')).toBeVisible()
  expect(ids).toHaveLength(1)
  await button('Retry original grant').click()
  await button('Check grant').click()
  await expect(page.getByRole('status')).toContainText('6 available')
  expect(ids).toEqual([ids[0], ids[0]])
  await expect(button('Close')).toBeFocused()
  await button('Close').click()
  await grant.click()
  await expect(dialog).toContainText('6 scans')
  await expect(dialog).toContainText('8 scans')
  await expect(reason).toHaveValue('')
  await reason.fill('A second interruption')
  await button('Grant 2 scans').click()
  await expect(dialog).toContainText('6 to 8 scans')
  expect(ids[2]).not.toBe(ids[0])
  await button('Close').click()
  await expect(page.getByText('4 daily + 4 extra')).toBeVisible()
})

test('A105 confirms player access changes, checks a lost reply and closes on revocation', async ({
  page,
}) => {
  const { localSql } = await import('../../fixtures/services')
  const { player } = await import('../../fixtures/player')
  const p = player()
  const email = randomUUID() + '@example.test'
  localSql(
    "insert into public.admin_grants(email) values(:'email');update public.players set nickname='Sam' where id=:'id'",
    { email, id: p.id },
  )
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await page.goto('/')
  await page.getByLabel('Administrator email').fill(email)
  await button('Send code').click()
  await expect(page.getByLabel('Email code')).toBeVisible()
  await page.getByLabel('Email code').fill(await adminCode(email))
  await button('Verify and sign in').click()
  await button('Users').click()
  await page.getByRole('searchbox').fill(p.id)
  await page
    .getByRole('row')
    .filter({ hasText: p.id + '@example.test' })
    .getByRole('button')
    .click()
  const dialog = page.getByRole('dialog')
  const disable = button('Disable account')
  await disable.click()
  await expect(button('Cancel')).toBeFocused()
  await expect(dialog).toContainText(p.id + '@example.test')
  await expect(dialog).toContainText('original deadline')
  await page.keyboard.press('Escape')
  await expect(disable).toBeFocused()
  await disable.click()
  await page.route(
    '**/players/*/disable',
    async (route) => {
      expect((await route.fetch()).status()).toBe(200)
      await route.abort()
    },
    { times: 1 },
  )
  await dialog.getByRole('button', { name: 'Disable account' }).click()
  await expect(dialog.getByRole('alert')).toBeVisible()
  await button('Refresh account').click()
  await expect(page.getByText('Disabled', { exact: true })).toBeVisible()
  await expect(button('Grant scans')).toHaveCount(0)
  await button('Restore account').click()
  await expect(button('Cancel')).toBeFocused()
  await expect(dialog).toContainText('Previous sessions stay signed out')
  await dialog.getByRole('button', { name: 'Restore account' }).click()
  await expect(page.getByText('Active', { exact: true })).toBeVisible()
  await expect(button('Grant scans')).toBeVisible()
  await disable.click()
  localSql("delete from public.admin_grants where email=:'email'", { email })
  await expect(page.getByText('Access no longer available')).toBeVisible()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByText(p.id + '@example.test', { exact: false })).toHaveCount(0)
})
