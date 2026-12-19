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
  await button('Back to user').click()
  await page.locator('header').getByRole('button', { name: 'Users' }).click()
  await expect(search).toHaveValue(name)
  await expect(page.getByLabel('Access', { exact: true })).toHaveValue('active')
  await expect(page.getByLabel('Joined', { exact: true })).toHaveValue('7')
  await expect(page.getByRole('button', { name: 'View', exact: true })).toHaveCount(2)
  localSql("delete from public.admin_grants where email=:'email'", { email })
  await expect(page.getByText('Access no longer available')).toBeVisible()
  await expect(page.getByText(name)).toHaveCount(0)
})
