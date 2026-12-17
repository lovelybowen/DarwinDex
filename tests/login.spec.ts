import { expect, test } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { localSql } from './fixtures'
import { playerCode } from './mail'

test.describe('Chinese browser', () => {
  test.use({ locale: 'zh-CN' })
  test('read both policies without sending or changing consent, then verify and return', async ({
    page,
  }) => {
    const email = randomUUID() + '@example.test'
    localSql("insert into public.player_admissions(email) values (:'email')", { email })
    let requests = 0
    page.on('request', (request) => {
      if (request.url().endsWith('/auth/challenges')) requests++
    })
    await page.setViewportSize({ width: 320, height: 650 })
    await page.goto('/')
    await page.addStyleTag({ content: 'html {font-size:125%}' })
    await page.evaluate(() => document.fonts.ready)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
    const address = page.getByLabel('邮箱地址')
    const agree = page.getByRole('checkbox')
    const send = page.getByRole('button', { name: '发送验证码' })
    await expect(address).toBeVisible()
    await address.fill(email)
    await expect(agree).not.toBeChecked()
    await expect(send).toBeDisabled()
    await page.getByRole('link', { name: '隐私政策' }).click()
    await expect(page.getByRole('heading', { name: '隐私政策' })).toBeVisible()
    await page.goBack()
    await expect(agree).not.toBeChecked()
    await agree.check()
    await page.getByRole('link', { name: '用户协议' }).click()
    await page.getByRole('button', { name: '返回登录' }).click()
    await expect(address).toHaveValue(email)
    await expect(agree).toBeChecked()
    expect(requests).toBe(0)
    await send.click()
    const input = page.getByLabel('六位验证码')
    await expect(input).toBeVisible()
    await expect(page.getByText(/后可重新发送/)).toBeVisible()
    const code = await playerCode(email, 'zh')
    await input.fill(code === '000000' ? '111111' : '000000')
    await page.getByRole('button', { name: '验证登录' }).click()
    await expect(page.getByRole('main').getByRole('alert')).toContainText('验证码错误')
    await input.fill(code)
    await page.getByRole('button', { name: '验证登录' }).click()
    await page.getByRole('button', { name: '个人资料' }).click()
    await expect(page.getByText(email)).toBeVisible()
    await expect(page.getByRole('img', { name: '像素狐狸' })).toBeVisible()
    await page.getByRole('button', { name: 'English' }).click()
    await page.reload()
    await page.getByRole('button', { name: 'PROFILE' }).click()
    await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible()
    await page.getByRole('button', { name: '简体中文' }).click()
    await expect(page.getByText(email)).toBeVisible()
    const secondTab = await page.context().newPage()
    await secondTab.goto('/')
    await secondTab.getByRole('button', { name: '个人资料' }).click()
    await expect(secondTab.getByText(email)).toBeVisible()
    await page.getByRole('button', { name: '退出登录' }).click()
    await expect(address).toHaveValue('')
    await expect(agree).not.toBeChecked()
    await expect(page.getByText(email)).toHaveCount(0)
    await expect(secondTab.getByLabel('邮箱地址')).toHaveValue('')
    await expect(secondTab.getByText(email)).toHaveCount(0)
  })
})

test('English sign-in supports correcting an email and explains denied admission', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Start exploring' })).toBeVisible()
  const email = randomUUID() + '@example.test'
  await page.getByLabel('Email address').fill(email)
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: 'Email me a code' }).click()
  await page.getByRole('button', { name: 'Change email' }).click()
  const other = randomUUID() + '@example.test'
  await page.getByLabel('Email address').fill(other)
  await page.getByRole('button', { name: 'Email me a code' }).click()
  const input = page.getByLabel('Email code')
  await expect(input).toBeVisible()
  await input.fill(await playerCode(other))
  await page.getByRole('button', { name: 'VERIFY EMAIL' }).click()
  await expect(page.getByRole('main').getByRole('alert')).toContainText('eligibility')
  await expect(page.getByRole('button', { name: 'Email me a code' })).toBeVisible()
})
