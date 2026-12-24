import { expect, test } from '@playwright/test'
import { checkEntry } from '../../helpers/entry'

const website = 'http://127.0.0.1:3043/'
const player = 'https://app.darwindex.app/'

test('desktop demo uses only local assets, needs no permissions and keeps both codes visible', async ({
  page,
}) => {
  const unexpected: string[] = []
  await page.route('**/*', (route) => {
    const request = route.request()
    if (
      request.method() !== 'GET' ||
      !request.url().startsWith(website) ||
      ['fetch', 'xhr'].includes(request.resourceType())
    ) {
      unexpected.push(request.url())
      return route.abort()
    }
    return route.continue()
  })
  await page.addInitScript(() => {
    const fail = () => {
      throw new Error('Unexpected permission request')
    }
    navigator.mediaDevices.getUserMedia = fail
    navigator.geolocation.getCurrentPosition = fail
    navigator.geolocation.watchPosition = fail
  })
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto(website)
  const codes = page.getByRole('img', { name: /QR code/ })
  await expect(codes).toHaveCount(2)
  await expect(page.getByRole('link', { name: 'Start Exploring' })).toHaveCount(0)
  await page.evaluate(() => document.fonts.ready)
  const initial = await codes.first().boundingBox()
  expect(initial?.width).toBeGreaterThanOrEqual(160)
  expect(initial?.width).toBeLessThanOrEqual(180)
  for (const [index, step] of ['Discover.', 'Scan.', 'Collect.', 'Discover.'].entries()) {
    await page.evaluate((time) => {
      for (const animation of document.getAnimations()) {
        animation.pause()
        animation.currentTime = time
      }
    }, [500, 3300, 5500, 7500][index]!)
    const label = page.getByText(step, { exact: true })
    await expect(label).toBeInViewport()
    await expect(label).toHaveCSS('color', 'rgb(98, 220, 145)')
    expect(await codes.first().boundingBox()).toEqual(initial)
  }
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect.poll(() => page.evaluate(() => document.getAnimations().length)).toBe(0)
  for (const width of [1024, 768]) {
    await page.setViewportSize({ width, height: 768 })
    await expect(codes).toHaveCount(2)
  }
  await page.getByRole('link', { name: 'Scroll down' }).click()
  await expect(page.getByRole('heading', { name: 'One species, many faces.' })).toBeInViewport()
  await codes.last().scrollIntoViewIfNeeded()
  await expect(codes.last()).toBeInViewport()
  await page.getByRole('link', { name: 'DarwinDex', exact: true }).click()
  await expect(page.getByRole('heading').first()).toBeInViewport()
  expect(unexpected).toEqual([])
  expect(errors).toEqual([])
})

test.describe('phone and tablet', () => {
  test.use({ hasTouch: true, locale: 'zh-CN', viewport: { width: 390, height: 884 } })
  test('language and navigation menus dismiss, return focus and remember an explicit choice', async ({
    page,
  }) => {
    await page.goto(website)
    const languages = page.getByRole('button', { name: '简体中文', exact: true }).first()
    const menu = page.getByRole('button', { name: '导航菜单' })
    await expect(page.getByRole('link', { name: '开始探索' })).toHaveCount(2)
    await menu.click()
    await expect(page.getByRole('link', { name: '玩法介绍' })).toBeFocused()
    await languages.click()
    await expect(menu).toHaveAttribute('aria-expanded', 'false')
    await page.keyboard.press('Escape')
    await expect(languages).toBeFocused()
    await languages.click()
    await page.getByRole('button', { name: 'English' }).click()
    await expect(page.getByRole('button', { name: 'English' })).toBeFocused()
    await page.reload()
    await expect(page.getByRole('heading').first()).toContainText('Real animals.')
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    await page.getByRole('button', { name: 'Navigation menu' }).click()
    await page.getByRole('link', { name: 'How It Works' }).click()
    await expect(page.getByRole('button', { name: 'Navigation menu' })).toHaveAttribute(
      'aria-expanded',
      'false',
    )
    await expect(page.locator('#how')).toBeFocused()
  })
  test('both direct links survive rotation, large text and reduced motion', async ({ page }) => {
    await page.goto(website)
    await page.addStyleTag({ content: 'html{font-size:125%}' })
    const links = page.getByRole('link', { name: '开始探索' })
    await expect(links).toHaveCount(2)
    await page.evaluate(() => document.fonts.ready)
    for (const [width, height] of [
      [320, 568],
      [568, 320],
      [844, 390],
      [768, 1024],
      [1024, 768],
    ] as const) {
      await page.setViewportSize({ width, height })
      await expect(links.first()).toBeInViewport({ ratio: 1 })
      await expect(page.getByRole('img', { name: /二维码/ })).toHaveCount(0)
      for (const link of await links.all()) {
        await expect(link).toHaveAttribute('href', player)
        expect((await link.boundingBox())?.height).toBeGreaterThanOrEqual(56)
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
    }
    await page.route(player, (route) => route.fulfill({ body: 'H5', contentType: 'text/html' }))
    await links.last().click()
    await expect(page).toHaveURL(player)
  })
})

test('www and H5 share only the language choice, replacing an older app-only value', async ({
  page,
  context,
  baseURL,
}) => {
  const www = 'https://www.darwindex.app/'
  // Simulate distinct HTTPS origins entirely from the two local builds. Never contact production.
  await context.addCookies([{ url: player, name: 'darwindex_language', value: 'en' }])
  let sessionTag = 'original'
  let owner = '77192a59-50be-4c48-ad54-5e104508a8e1'
  let revoked = false
  let sessions = 0
  await context.route('**/*', async (route) => {
    const url = new URL(route.request().url())
    const scanner = url.pathname === '/v1/player/scanner'
    if (url.pathname === '/v1/player/session' || scanner) {
      if (!scanner) sessions++
      return route.fulfill({
        status: revoked ? 403 : 200,
        headers: {
          'access-control-allow-origin': new URL(player).origin,
          'access-control-allow-credentials': 'true',
        },
        json: revoked
          ? { code: 'forbidden' }
          : scanner
            ? {
                allowance: 5,
                remaining: 5,
                restriction: null,
                active: null,
                resetAt: '2026-12-18T00:00:00Z',
              }
            : {
                sessionTag,
                player: {
                  id: owner,
                  email: 'test@example.test',
                  nickname: 'Test',
                  timeZone: 'UTC',
                },
              },
      })
    }
    const local =
      url.origin === new URL(www).origin
        ? website
        : url.origin === new URL(player).origin
          ? baseURL
          : undefined
    if (!local) return route.abort()
    const response = await page.request.get(new URL(local).origin + url.pathname + url.search)
    await route.fulfill({ response })
  })
  await page.goto(www)
  await page.getByRole('button', { name: 'English' }).click()
  await page.getByRole('button', { name: '简体中文' }).click()
  await page.goto(player)
  await page.getByRole('button', { name: '档案' }).click()
  await expect(page.getByRole('button', { name: '退出登录' })).toBeVisible()
  await page.getByRole('button', { name: /语言/ }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'English' }).click()
  await page.reload()
  await page.getByRole('button', { name: 'PROFILE' }).click()
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible()
  const transition = (event: 'pagehide' | 'pageshow') =>
    page.evaluate(
      (event) => window.dispatchEvent(new PageTransitionEvent(event, { persisted: true })),
      event,
    )
  await page.getByRole('button', { name: /About DarwinDex/ }).click()
  for (const link of ['Privacy Policy', 'Terms of Use', 'Credits & Attribution']) {
    const trigger = page.getByRole('link', { name: link, exact: true })
    await expect(trigger).toHaveAttribute('target', '_blank')
    const [doc] = await Promise.all([context.waitForEvent('page'), trigger.click()])
    await expect(doc.locator('h1')).toHaveText(link)
    expect(await doc.evaluate(() => [document.referrer, window.opener])).toEqual(['', null])
    await doc.setViewportSize({ width: 1201, height: 850 })
    await doc.addStyleTag({ content: 'html { font-size: 125% }' })
    await doc.evaluate(() => document.fonts.ready)
    const tabs = await doc.locator('nav').first().boundingBox()
    const back = await doc.locator('header button').first().boundingBox()
    expect(tabs!.x + tabs!.width).toBeLessThanOrEqual(back!.x)
    const before = sessions
    await transition('pagehide')
    await expect(trigger).toHaveCount(0)
    await doc.locator('nav a[href="/terms"]').click()
    await Promise.all([
      doc.waitForEvent('close'),
      doc
        .getByRole('button', { name: /Back to About/ })
        .last()
        .click(),
    ])
    await transition('pageshow')
    await expect(trigger).toBeFocused()
    expect(sessions).toBeGreaterThan(before)
  }
  for (const change of ['session', 'owner', 'revoked']) {
    const credits = page.getByRole('link', { name: 'Credits & Attribution' })
    const [doc] = await Promise.all([context.waitForEvent('page'), credits.click()])
    await transition('pagehide')
    await expect(credits).toHaveCount(0)
    await doc.close()
    if (change === 'session') sessionTag = 'replacement'
    if (change === 'owner') owner = '77192a59-50be-4c48-ad54-5e104508a8e2'
    if (change === 'revoked') revoked = true
    await transition('pageshow')
    const about = page.getByRole('button', { name: /About DarwinDex/ })
    if (revoked) {
      await expect(page.getByLabel('Email', { exact: true })).toBeVisible()
      await expect(about).toHaveCount(0)
    } else {
      await expect(about).toBeVisible()
      await expect(page.getByRole('link', { name: 'Privacy Policy' })).toHaveCount(0)
      await about.click()
    }
  }
  await page.goto(www)
  await expect(page.getByRole('button', { name: 'English' })).toBeVisible()
  expect(await context.cookies([www, player])).toEqual([
    expect.objectContaining({
      domain: '.darwindex.app',
      name: 'darwindex_language',
      value: 'en',
      secure: true,
    }),
  ])
})

for (const locale of ['en-US', 'zh-CN']) {
  test.describe('W101 ' + locale, () => {
    test.use({ locale, hasTouch: true })
    test('public entry translation and layout', async ({ page }, info) => {
      await checkEntry(page, info, 'W101', locale === 'zh-CN')
    })
  })
}

test('sample groups wrap independently and give focus and scroll back to their opener', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 960 })
  await page.goto(website)
  await page.getByRole('link', { name: 'Collection' }).click()
  const dialog = page.getByRole('dialog')
  const cat = page.getByRole('button', { name: /Sunlit stripes/ })
  const duck = page.getByRole('button', { name: /Mallard/ })
  const y = () => page.evaluate(() => window.scrollY)
  for (const opener of [cat, duck]) {
    await opener.scrollIntoViewIfNeeded()
    await opener.focus()
    const start = await y()
    await page.keyboard.press('Enter')
    await expect(dialog).toContainText(opener === cat ? /01 \/ 03/ : /01 \/ 05/)
    await page.keyboard.press('ArrowLeft')
    await expect(dialog).toContainText(opener === cat ? /03 \/ 03/ : /05 \/ 05/)
    if (opener === cat) {
      await expect(dialog.locator('p')).toContainText('white paws')
      await expect(dialog.getByRole('img')).toHaveAccessibleName(/white paws/i)
    } else {
      await expect(dialog).toContainText('???')
      await expect(dialog).toContainText(/five gold stars/i)
      await expect(dialog).not.toContainText(/Mallard|Anas|Vulpes|Fox|OVR/i)
      await expect(dialog.getByRole('img')).toHaveAccessibleName('??? · Five stars')
    }
    await dialog.getByRole('button', { name: 'Next card' }).click()
    await expect(dialog).toContainText(opener === cat ? 'white bib' : 'white ring')
    await page.keyboard.press('ArrowRight')
    await expect(dialog).toContainText(opener === cat ? 'striped tail' : 'pink')
    await page.mouse.click(25, 25)
    await expect(dialog).toBeVisible()
    await opener.evaluate((button) => button.focus())
    expect(await dialog.evaluate((node) => node.contains(document.activeElement))).toBe(true)
    await page.keyboard.press('Escape')
    await expect(opener).toBeFocused()
    await expect.poll(y).toBe(start)
    await opener.click()
    await dialog.getByRole('button', { name: 'Close', exact: true }).click()
    await expect(opener).toBeFocused()
    await expect.poll(y).toBe(start)
  }
  await expect(page.getByText('60 / 100 XP')).toBeVisible()
  await page.getByRole('button', { name: 'Clue 2' }).click()
  await expect(page.getByText(/surface of a pond/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Clue 1' })).toHaveAttribute('aria-pressed', 'false')
})

test.describe('touch samples', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 884 } })

  test('swiping the card keeps the original group and rotation preserves the return target', async ({
    page,
    context,
  }) => {
    await page.goto(website)
    await page.getByRole('button', { name: 'Navigation menu' }).tap()
    await page.getByRole('link', { name: 'Collection' }).tap()
    await page.getByRole('button', { name: 'Next cat' }).tap()
    const opener = page.getByRole('button', { name: /Sleepy tabby/ })
    await expect(opener).toBeInViewport({ ratio: 1 })
    await opener.tap()
    const dialog = page.getByRole('dialog')
    await expect(dialog).toContainText('02 / 03')
    const card = dialog.getByRole('img')
    const box = (await card.boundingBox())!
    const session = await context.newCDPSession(page)
    for (const type of ['touchStart', 'touchMove', 'touchEnd'] as const) {
      const x = box.x + box.width * (type === 'touchStart' ? 0.8 : 0.2)
      await session.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: type === 'touchEnd' ? [] : [{ x, y: box.y + box.height / 2 }],
      })
    }
    await expect(dialog.locator('p')).toContainText('white paws')
    await page.addStyleTag({ content: 'html{font-size:125%}' })
    await page.setViewportSize({ width: 568, height: 320 })
    await expect(dialog).toContainText('03 / 03')
    for (const button of await dialog.getByRole('button').all()) {
      await expect(button).toBeInViewport({ ratio: 1 })
    }
    await dialog.getByRole('button', { name: 'Back to examples' }).click()
    await expect(opener).toBeFocused()
    await expect(opener).toBeInViewport()
  })
})

test('FAQ selection and the original footer link survive a round trip through all three drafts', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 960 })
  await page.goto(website)
  await page.getByRole('link', { name: 'FAQ' }).click()
  const questions = page.locator('#faq button')
  const expanded = page.locator('#faq [aria-expanded=true]')
  await expect(questions).toHaveCount(10)
  await expect(page.locator('footer')).toContainText('Contact Us (email pending)')
  await expect(page.locator('a[href^="mailto:"]')).toHaveCount(0)
  await expect(expanded).toHaveText('Is DarwinDex free?')
  await questions.nth(7).press('Enter')
  await expect(expanded).toHaveText('Who can see my photos?')
  await questions.nth(7).press('Space')
  await expect(expanded).toHaveCount(0)
  await questions.nth(7).click()
  await page.getByRole('button', { name: 'English' }).click()
  await page.getByRole('button', { name: '简体中文' }).click()
  await expect(expanded).toHaveText('谁能看到我的照片？')
  const privacy = page.getByRole('link', { name: '隐私政策' })
  await privacy.scrollIntoViewIfNeeded()
  await page.evaluate(() => document.fonts.ready)
  const y = await page.evaluate(() => scrollY)
  await privacy.click()
  await expect(page.locator('h1')).toHaveText('隐私政策')
  await expect(page.locator('article')).toContainText('不发送坐标')
  await page.getByRole('link', { name: '用户协议' }).click()
  await expect(page.locator('article')).toContainText('30 分钟')
  await page.getByRole('link', { name: '来源与署名' }).click()
  await expect(page.locator('h1')).toHaveText('来源与署名')
  await page.locator('aside button').last().press('Enter')
  await expect(page.locator('h2').last()).toBeFocused()
  await expect(page.locator('aside [aria-current]')).toContainText('更正署名')
  await page.locator('footer button').first().click()
  await expect(privacy).toBeFocused()
  await expect(expanded).toHaveText('谁能看到我的照片？')
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(y)
  await privacy.click()
  await expect(page.locator('h1')).toHaveText('隐私政策')
  await page.goBack()
  await expect(privacy).toBeFocused()
  await expect(expanded).toHaveText('谁能看到我的照片？')
})

test('mobile contents, independent original licenses and a rotated return preserve the reader’s place', async ({
  page,
}) => {
  await page.goto(website)
  await page.locator('#faq button').nth(7).click()
  const from = page.locator('footer a[href="/credits"]')
  await from.click()
  const contents = page.locator('button[aria-haspopup=dialog]')
  const sheet = page.getByRole('dialog')
  await expect(page.locator('details[open]')).toHaveCount(0)
  await contents.click()
  await expect(sheet.locator('[aria-current]')).toContainText('Animal information')
  await sheet.getByRole('button', { name: /Type & licenses/ }).click()
  await expect(page.getByRole('heading', { name: 'Type & licenses' })).toBeFocused()
  await expect(contents).toContainText('04 / 05')
  const y = await page.evaluate(() => scrollY)
  await contents.click()
  await page.mouse.move(20, 55)
  await page.mouse.wheel(0, 500)
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  )
  await page.keyboard.press('Escape')
  await expect(contents).toBeFocused()
  expect(await page.evaluate(() => scrollY)).toBe(y)
  for (const summary of await page.locator('summary').all()) await summary.click()
  await expect(page.locator('details[open]')).toHaveCount(3)
  await page.getByRole('button', { name: '简中' }).click()
  await expect(contents).toContainText('字体与许可')
  for (const [i, name] of ['PressStart2P', 'VT323', 'FieldPixel'].entries()) {
    const details = page.locator('details').nth(i)
    const original = await page.request.get(website + 'licenses/' + name + '-OFL.txt')
    expect(await details.locator('pre').textContent()).toBe(
      (await original.text()).replaceAll('\r\n', '\n'),
    )
    await details.getByRole('button', { name: /收起/ }).click()
    await expect(details.locator('summary')).toBeFocused()
    await expect(page.locator('details[open]')).toHaveCount(2 - i)
  }
  await expect(page.getByRole('link', { name: /Animal Diversity Web/ })).toHaveAttribute(
    'target',
    '_blank',
  )
  await page.setViewportSize({ width: 844, height: 390 })
  await page.locator('header button').first().click()
  await expect(from).toBeFocused()
  await expect(from).toBeInViewport({ ratio: 1 })
  await expect(page.locator('#faq [aria-expanded=true]')).toHaveText('谁能看到我的照片？')
})

test('direct access at large text keeps the last short chapter selected and returns to the footer', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 884 })
  await page.goto(website)
  await page.goto(website + 'terms#settings')
  await page.addStyleTag({ content: 'html{font-size:125%}' })
  await expect(page.getByText('DRAFT FOR REVIEW')).toBeVisible()
  const bar = page.locator('[aria-haspopup=dialog]')
  await bar.click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /Sharing & contact/ })
    .click()
  await expect(bar).toHaveAccessibleName(/06 .*Sharing & contact/)
  await page.locator('footer button').last().click()
  await expect(page.locator('h1')).toBeFocused()
  await page.locator('header button').first().click()
  await expect(page.locator('#footer')).toBeFocused()
  await expect(page.locator('#footer')).toBeInViewport()
})
