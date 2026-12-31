import { strict as assert } from 'node:assert'
import { chromium, expect } from '@playwright/test'
import { preview } from 'vite'

// Test the built iframe, including the real asset paths and the admin session replacement.
const server = await preview({
  configFile: false,
  build: { outDir: 'storybook-static' },
  preview: { host: '127.0.0.1', port: 0 },
})
try {
  const baseURL = server.resolvedUrls!.local[0]!
  const browser = await chromium.launch()
  try {
    const page = await browser.newPage({
      baseURL,
      viewport: { width: 320, height: 568 },
      reducedMotion: 'reduce',
      hasTouch: true,
    })
    const errors: string[] = []
    await page.addInitScript(() => {
      document.addEventListener('securitypolicyviolation', (event) => {
        throw new Error('Blocked by Storybook CSP: ' + event.violatedDirective)
      })
    })
    page.on('pageerror', (error) => errors.push(error.message))
    page.on('response', (response) => {
      if (!response.ok()) errors.push(new URL(response.url()).pathname)
    })
    await page.route('**/*', (route) => {
      const url = new URL(route.request().url())
      if (url.origin === new URL(baseURL).origin && !url.pathname.startsWith('/v1/')) {
        return route.continue()
      }
      errors.push('Unexpected network request')
      return route.abort()
    })

    const checked = new Set<string>()
    async function open(id: string, text: string) {
      await page.goto(`iframe.html?viewMode=story&id=${id}&globals=fontSize:large`)
      await expect(page.locator('#storybook-root')).toHaveAttribute('data-completed-story', id)
      await expect(page.getByText(text, { exact: true }).first()).toBeVisible()
      const fonts = await page.evaluate(async () => {
        const names = ['FieldPixel', 'Press Start 2P', 'VT323']
        return Promise.all(
          names.map(async (name) => (await document.fonts.load('16px "' + name + '"')).length),
        )
      })
      assert.deepEqual(fonts, [1, 1, 1], id)
      await expect(page.locator('html')).toHaveCSS('font-size', '20px')
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320, id)
      assert.deepEqual(errors, [], id)
      checked.add(id)
      console.log(id)
    }

    for (const variant of ['link', 'submit']) {
      const link = variant === 'link'
      const name = link ? 'Start Exploring' : 'Send code'
      await open('shared-ui-primary-action--' + variant, name)
      const action = page.getByRole(link ? 'link' : 'button', { name })
      await page.keyboard.press('Tab')
      await expect(action).toBeFocused()
      await expect(action).toHaveCSS('outline-color', 'rgb(251, 191, 36)')
      await expect(action).toHaveCSS('background-image', /linear-gradient/)
      const bounds = await action.boundingBox()
      assert.ok(bounds && bounds.height >= 56 && bounds.width >= 44)
      await expect(action).toHaveCSS('outline-style', 'solid')
      if (link) {
        await page.keyboard.press('Enter')
        await expect(page).toHaveURL(/#explore$/)
      }
      await action.hover()
      await page.mouse.down()
      await expect(action).toHaveCSS('transform', 'none')
      await page.mouse.up()
      await page.emulateMedia({ reducedMotion: 'no-preference' })
      await page.mouse.down()
      await expect(action).toHaveCSS('transform', 'matrix(1, 0, 0, 1, 0, 3)')
      await page.mouse.up()
      await expect(action).toHaveCSS('transform', 'none')
      if (link) {
        await page.getByRole('link', { name: '开始探索' }).tap()
        await expect(page).toHaveURL(/#explore-zh$/)
      } else {
        const waiting = page.getByRole('button', { name: '请稍候…' })
        await expect(waiting).toBeDisabled()
        await waiting.hover()
        await page.mouse.down()
        await expect(waiting).toHaveCSS('transform', 'none')
        await page.mouse.up()
      }
      await page.emulateMedia({ reducedMotion: 'reduce' })
    }

    await open('shared-ui-design-tokens--typography', '开始探索')
    await expect(page.getByText('开始探索')).toHaveCSS('font-weight', '700')
    await expect(page.getByText('Start exploring')).toBeVisible()
    for (const lang of ['english', 'chinese']) {
      const en = lang === 'english'
      await open('website-w101-demo--' + lang, en ? 'Discover.' : '发现')
      const photos = page.locator('#storybook-root [data-step] img')
      await expect(page.locator('#storybook-root [data-scene] img')).toHaveAttribute(
        'data-loaded',
        'true',
      )
      await expect(photos).toHaveCount(3)
      await photos.evaluateAll((items) =>
        Promise.all(items.map((img) => (img as HTMLImageElement).decode())),
      )
      const photo = page.getByRole('img', { name: en ? /capybara/ : /水豚/ })
      await expect(photo.locator('xpath=ancestor::div[2]')).not.toHaveCSS('box-shadow', 'none')
      await open('h5-h101-handheld--' + lang, en ? 'SIGN IN' : '登录')
      await expect(
        page.getByRole('button', { name: en ? 'EMAIL ME A CODE' : '发送验证码' }),
      ).toBeDisabled()
      await expect(page.getByRole('img', { name: en ? 'Available' : '可操作' })).toBeVisible()
      const policy = page.getByRole('link', { name: en ? 'Privacy Policy' : '隐私政策' })
      await policy.focus()
      await page.keyboard.press('Enter')
      await expect(page.getByRole('dialog')).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(policy).toBeFocused()
      await open('h5-recovery--' + lang, en ? 'Can’t reach DarwinDex' : '暂时无法连接服务')
      const reconnect = page.locator('footer button')
      await reconnect.focus()
      await page.keyboard.press('Enter')
      await expect(reconnect).toBeDisabled()
      await expect(page.getByRole('alert')).toHaveText(en ? 'Try again later.' : '请稍后重试。')
      await expect(reconnect).toBeEnabled()
      await open('h5-dex--' + lang, en ? 'MY DEX' : '我的图鉴')
      await expect(page.getByRole('alert')).toBeVisible()
      await page.getByRole('button', { name: en ? 'Retry' : '重试' }).tap()
      await expect(page.getByRole('status')).toContainText(en ? 'No matches' : '没有匹配结果')
      const filter = page.getByRole('button', { name: en ? 'Filters' : '筛选' })
      await filter.focus()
      await page.keyboard.press('Enter')
      const birds = page.getByRole('button', { name: en ? 'Birds' : '鸟类' })
      const reset = page.getByRole('button', { name: en ? 'Reset' : '重置' })
      await reset.tap()
      await expect(birds).toHaveAttribute('aria-pressed', 'false')
      await page.keyboard.press('Escape')
      await expect(filter).toBeFocused()
      await page.keyboard.press('Enter')
      await expect(birds).toHaveAttribute('aria-pressed', 'true')
      await reset.tap()
      await page.getByRole('button', { name: en ? 'APPLY' : '确认筛选' }).tap()
      await expect(page.getByRole('status')).toHaveText(en ? 'Loading…' : '正在加载…')
      await open('h5-cards--' + lang, en ? 'DR. LIN' : '林博士')
      const badges = page.locator('#storybook-root p b')
      await expect(badges).toHaveText(
        en
          ? ['COMMON', 'UNCOMMON', 'RARE', 'EPIC', 'LEGENDARY']
          : ['普通', '不常见', '稀有', '史诗', '传说'],
      )
      const colors = ['muted', 'primary-top', 'info', 'violet', 'gold']
      for (const [index, color] of colors.entries()) {
        const actual = await badges.nth(index).evaluate((badge) => badge.style.backgroundColor)
        assert.equal(actual, 'var(--' + color + ')')
      }
      if (en) await expect(badges.nth(2).locator('..')).toHaveText('RARE Rare')
      await expect(
        page.getByRole('button', { name: en ? 'Look at the ears.' : '看看耳朵。' }),
      ).toBeVisible()
      await page.getByRole('button', { name: en ? 'Close' : '关闭' }).click()
      await expect(page.getByRole('button', { name: en ? 'ASK DR. LIN' : '请林博士讲解' })).toBeFocused()
      await page.keyboard.press('Enter')
      await expect(page.getByRole('button', { name: en ? 'Close' : '关闭' })).toBeFocused()
      await open('h5-cards--inline-' + lang, en ? 'Domestic Cat' : '家猫')
      const fact = page.locator('article button[aria-expanded]')
      await fact.click()
      await expect(fact).toHaveAttribute('aria-expanded', 'true')
      await page.keyboard.press('Escape')
      await expect(fact).toBeFocused()
      await open('h5-cards--loading-' + lang, en ? 'Loading…' : '正在加载…')
      const loading = page.getByRole('status')
      await expect(loading).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
      await expect(loading).toHaveCSS('box-shadow', 'none')
      await expect(loading).toHaveCSS('border-top-width', '0px')
      await open('h5-navigation--card-' + lang, en ? 'MY CARD' : '我的卡片')
      const share = page.getByRole('button', { name: en ? 'SHARE' : '分享' })
      await expect(share).toBeDisabled()
      await expect(share).toHaveAccessibleDescription(en ? 'Sharing is unavailable.' : '分享暂不可用。')
      await page.getByRole('button', { name: en ? 'SCAN AGAIN' : '再次扫描' }).tap()
      await expect(page.getByRole('status')).toContainText(en ? '100 SCANS' : '100 次')
      await open('h5-navigation--' + lang, en ? 'SCANNER' : '扫描器')
      const dex = page.getByRole('button', { name: en ? 'DEX' : '图鉴', exact: true })
      const profile = page.getByRole('button', { name: en ? 'PROFILE' : '档案', exact: true })
      const scan = page.getByRole('button', { name: en ? 'SCAN' : '扫描', exact: true })
      const unread = en ? 'New collection' : '有新收藏'
      await expect(dex).toHaveAccessibleDescription(unread)
      await expect(page.getByRole('status')).toContainText(en ? '100 SCANS' : '100 次')
      await dex.tap()
      await expect(dex).toHaveAttribute('aria-current', 'page')
      await expect(dex).toHaveAccessibleDescription(unread)
      await expect(page.getByText('1/200')).toBeVisible()
      await page.setViewportSize({ width: 640, height: 320 })
      await profile.tap()
      await expect(profile).toHaveAttribute('aria-current', 'page')
      await expect(dex).toHaveAccessibleDescription(unread)
      await expect(page.getByText('LV. 2')).toBeInViewport()
      await scan.tap()
      await expect(page.getByRole('status')).toBeInViewport()
      await page.setViewportSize({ width: 320, height: 568 })
    }
    await open('h5-collection--confirm-discard', 'Discard this card?')
    const discard = page.getByRole('dialog')
    await expect(discard.getByRole('button', { name: 'CANCEL' })).toBeFocused()
    await discard.getByRole('button', { name: 'Discard card' }).tap()
    await expect(discard.getByRole('alert')).toHaveText('Discard not confirmed. Reconnect and retry.')
    await page.keyboard.press('Escape')
    await expect(discard).toHaveCount(0)
    await open('h5-collection--checking-expiry', '丢弃这张卡片？')
    await expect(discard.getByRole('button', { name: '丢弃卡片' })).toBeDisabled()
    await discard.getByRole('button', { name: '取消' }).tap()
    await expect(discard).toHaveCount(0)
    await open('h5-navigation--busy', 'Signing out…')
    await expect(page.getByRole('img', { name: 'Available' })).toBeVisible()
    await expect(page.locator('footer button:disabled')).toHaveCount(3)
    await open('h5-navigation--interrupted', '扫描暂停')
    await expect(page.getByRole('img', { name: '操作中断' })).toBeVisible()
    await expect(page.getByRole('button', { name: '已暂停' })).toBeDisabled()
    const exit = page.getByRole('button', { name: '图鉴' })
    await expect(exit).toHaveAccessibleDescription('')
    await page.keyboard.press('Tab')
    await expect(exit).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(page.getByText('1/200')).toBeVisible()
    await open('admin-a101-sign-in--signed-out', 'Admin sign-in')
    const send = page.getByRole('button', { name: 'Send code' })
    await expect(send).toBeDisabled()
    await expect(send).toHaveCSS('background-color', 'rgb(87, 80, 241)')
    await expect(send).toHaveCSS('font-family', /system-ui/)
    await open('admin-a101-sign-in--unavailable', '服务暂不可用，请重试。')
    await expect(page.getByRole('button', { name: '发送验证码' })).toBeEnabled()
    await page.getByRole('textbox').clear()
    await expect(page.getByRole('alert')).toHaveCount(0)
    const { entries } = await (await fetch(new URL('index.json', baseURL))).json()
    const examples = Object.keys(entries).filter((id) => entries[id].type === 'story')
    assert.deepEqual(checked, new Set(examples), 'Check every story in the build')
    assert.deepEqual(await page.context().cookies(), [])
    assert.deepEqual(errors, [])
  } finally {
    await browser.close()
  }
} finally {
  await server.close()
}
