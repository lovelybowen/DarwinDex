import { expect, type Page, type TestInfo } from '@playwright/test'

// Only fresh, unauthenticated entry screens are eligible for public evidence.
export async function checkEntry(
  page: Page,
  info: TestInfo,
  screen: 'W101' | 'H101' | 'A101',
  zh: boolean,
) {
  const admin = screen === 'A101'
  const website = screen === 'W101'
  const language = zh ? 'zh-CN' : 'en'
  if (!website) {
    await page.route('**/v1/' + (admin ? 'admin' : 'player') + '/session', (route) =>
      route.fulfill({ status: 401, json: { code: 'unauthorized' } }),
    )
  }
  await page.goto(website ? 'http://127.0.0.1:3043/' : '/')
  if (admin && zh) {
    await page.getByRole('button', { name: 'Language' }).click()
    await page.getByRole('button', { name: '简体中文' }).click()
  }
  await expect(page.locator(website ? 'html' : 'main')).toHaveAttribute('lang', language)
  const heading = page.getByRole('heading', { level: 1 })
  const action = website
    ? page.getByRole('link', { name: zh ? '开始探索' : 'Start Exploring', exact: true }).first()
    : page.getByRole('button', {
        name: zh ? '发送验证码' : admin ? 'Send code' : 'EMAIL ME A CODE',
        exact: true,
      })
  if (website) {
    await expect(heading).toContainText(zh ? '真实的动物，' : 'Real animals.')
    await expect(action).toHaveAttribute('href', 'https://app.darwindex.app/')
  } else {
    await expect(heading).toHaveText(
      admin ? (zh ? '管理员登录' : 'Admin sign-in') : zh ? '开始探索' : 'Start exploring',
    )
    const email = zh ? '邮箱' : 'Email'
    const address = page.getByLabel(email, { exact: true })
    await expect(address).toHaveValue('')
    if (!admin) await expect(address).toHaveAttribute('placeholder', email)
    await expect(action).toBeDisabled()
    if (!admin) await expect(page.getByRole('checkbox')).not.toBeChecked()
  }

  const sizes = admin
    ? ([
        [1440, 960, 100],
        [800, 420, 125],
      ] as const)
    : ([
        [390, 884, 100],
        [320, 568, 125],
        [640, 320, 125],
      ] as const)
  for (const [width, height, scale] of sizes) {
    await page.setViewportSize({ width, height })
    await page.evaluate(async (size) => {
      document.documentElement.style.fontSize = size + '%'
      await document.fonts.ready
      await Promise.all(
        [...document.images].filter((i) => i.getClientRects().length).map((i) => i.decode()),
      )
    }, scale)
    if (admin) await action.scrollIntoViewIfNeeded()
    await expect(action).toBeInViewport({ ratio: 1 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
    expect(
      await action.evaluate(
        (el) => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight,
      ),
    ).toBe(true)
    const name = [screen, zh ? 'zh' : 'en', width + 'x' + height, scale].join('-')
    await info.attach(name, {
      body: await page.screenshot({ animations: 'disabled' }),
      contentType: 'image/png',
    })
  }
}
