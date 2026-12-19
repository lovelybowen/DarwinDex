import { expect, test } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { adminCode, playerCode } from '../../helpers/mail'

test.use({ baseURL: 'http://127.0.0.1:3048', viewport: { width: 1440, height: 960 } })
test('only preauthorized admins can sign in with player registration closed, revocation clears the open page', async ({
  page,
}) => {
  const { localSql } = await import('../../fixtures/services')
  const email = randomUUID() + '@example.test'
  localSql("insert into public.player_admissions(email) values (:'email')", { email })
  const player = process.env.NEXT_PUBLIC_API_URL + '/v1/player'
  const challenge = await page.request.post(player + '/auth/challenges', {
    data: { email, language: 'en', agreed: true },
  })
  expect(challenge.status()).toBe(200)
  const { challengeId } = await challenge.json()
  const login = await page.request.post(player + '/auth/sessions', {
    data: { email, challengeId, code: await playerCode(email), agreed: true },
  })
  expect(login.status()).toBe(200)
  const { player: profile } = await login.json()
  expect(profile.email).toBe(email)

  const changed = localSql(
    'update public.player_registration set enabled=false where enabled returning singleton',
  )
  try {
    await page.goto('/')
    const address = page.getByLabel('Administrator email')
    await address.fill(email)
    await page.getByRole('button', { name: 'Send code' }).click()
    await expect(page.getByRole('main').getByRole('alert')).toContainText('not authorized')
    await expect(page.getByLabel('Email code')).toHaveCount(0)
    localSql("insert into public.admin_grants(email) values (:'email')", { email })
    await page.getByRole('button', { name: 'Send code' }).click()
    const digits = page.getByLabel('Email code')
    await expect(digits).toBeFocused()
    await expect(digits).toHaveAttribute('type', 'password')
    await expect(page.getByRole('button', { name: 'Send new code' })).toBeDisabled()
    const code = await adminCode(email)
    await digits.fill(code === '000000' ? '111111' : '000000')
    await digits.press('Enter')
    await expect(page.getByRole('main').getByRole('alert')).toContainText('Incorrect code')
    await digits.fill(code)
    await digits.press('Enter')
    await expect(page.getByText(email)).toBeVisible()
    await page.reload()
    await expect(page.getByText(email)).toBeVisible()
    localSql("delete from public.admin_grants where email=:'email'", { email })
    await expect(page.getByRole('heading', { name: 'Access no longer available' })).toBeVisible()
    await expect(page.getByText(email)).toHaveCount(0)
    const session = await page.request.get(player + '/session')
    expect(session.status()).toBe(200)
    expect((await session.json()).player).toEqual(profile)
    await page.getByRole('button', { name: 'Return to admin sign-in' }).click()
    await expect(address).toHaveValue('')
  } finally {
    if (changed === 't') localSql('update public.player_registration set enabled=true')
  }
})

test('admin language, change email and sign-out are available on a short screen', async ({ page }) => {
  const { localSql } = await import('../../fixtures/services')
  const email = randomUUID() + '@example.test'
  localSql("insert into public.admin_grants(email) values (:'email')", { email })
  await page.setViewportSize({ width: 800, height: 420 })
  await page.goto('/')
  await page.addStyleTag({ content: 'html{font-size:125%}' })
  await page.getByRole('button', { name: 'Switch to Chinese' }).click()
  await page.getByLabel('管理员邮箱').fill(email)
  await page.getByRole('button', { name: '发送验证码' }).click()
  const digits = page.getByLabel('邮箱验证码')
  await expect(digits).toBeVisible()
  const code = await adminCode(email, 'zh')
  await digits.fill(code)
  await page.getByRole('button', { name: '更换邮箱' }).click()
  await expect(digits).toHaveCount(0)
  await expect(page.getByLabel('管理员邮箱')).toBeEditable()
  const next = randomUUID() + '@example.test'
  localSql("insert into public.admin_grants(email) values (:'email')", { email: next })
  await page.getByLabel('管理员邮箱').fill(next)
  await page.getByRole('button', { name: '发送验证码' }).click()
  await expect(digits).toHaveValue('')
  await digits.fill(await adminCode(next, 'zh'))
  await page.getByRole('button', { name: '验证并登录' }).click()
  await page.getByRole('button', { name: '退出登录' }).click()
  await expect(page.getByLabel('管理员邮箱')).toHaveValue('')
  await page.reload()
  await expect(page.getByLabel('Administrator email')).toHaveValue('')
  await expect(page.getByText(next)).toHaveCount(0)
})
