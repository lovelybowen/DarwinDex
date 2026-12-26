import { expect, type Locator, test } from '@playwright/test'
import { checkEntry } from '../../helpers/entry'

const website = 'http://127.0.0.1:3043/'
const player = 'https://app.darwindex.app/'

test('one wheel gesture moves one section and leaves the footer reachable', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 600 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto(website)
  await expect(page.locator('main').locator('..')).toHaveAttribute('data-direct', 'false')
  await page.evaluate(() => document.fonts.ready)
  const bar = await page.locator('header').evaluate((el) => el.getBoundingClientRect().bottom)
  for (const id of ['how', 'secrets', 'collection', 'parents', 'faq']) {
    await page.mouse.wheel(0, id === 'how' ? 100 : 2400)
    await expect
      .poll(() => page.locator('#' + id).evaluate((el) => el.getBoundingClientRect().top))
      .toBe(bar)
    // Separate gestures from the preceding wheel's inertial tail.
    await page.waitForTimeout(210)
  }
  await expect(page.locator('#footer')).toBeInViewport({ ratio: 1 })
  await page.locator('#faq button').last().click()
  await expect(page.locator('#footer')).toBeInViewport({ ratio: 1 })
  await expect(page.locator('#faq')).toBeInViewport({ ratio: 1 })
  await page.mouse.move(1100, 250)
  await page.mouse.wheel(0, -2400)
  await expect
    .poll(() => page.locator('#parents').evaluate((el) => el.getBoundingClientRect().top))
    .toBe(bar)
})

test('desktop demo uses only local assets, needs no permissions and keeps both codes visible', async ({
  page,
}) => {
  const unexpected: string[] = []
  const images: string[] = []
  await page.route('**/*', (route) => {
    const request = route.request()
    if (request.resourceType() === 'image') images.push(new URL(request.url()).pathname)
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
  await expect(codes.first()).toBeInViewport({ ratio: 1 })
  await expect(page.locator('#how')).not.toBeInViewport()
  const forest = page.locator('#top canvas')
  await expect(forest).toHaveAttribute('width', '1672')
  // The desktop hero needs neither the portrait masks nor later sections' artwork.
  expect(
    images.filter((path) =>
      /\/(forest-frames|capybara|silhouettes|valley|moonlit|samples\/)/.test(path),
    ),
  ).toEqual([])
  const box = (await forest.boundingBox())!
  const point = (x: number, y: number) =>
    [box.x + (x * box.width) / 1672, box.y + (y * box.height) / 941] as const
  await page.mouse.move(...point(1260, 410))
  await expect(forest).toHaveCSS('cursor', 'pointer')
  await page.mouse.click(...point(1180, 820), { clickCount: 3 })
  await expect
    .poll(
      () =>
        forest.evaluate((el: HTMLCanvasElement) => {
          const pixels = el.getContext('2d')!.getImageData(1090, 725, 180, 96).data
          let orange = 0
          for (let i = 0; i < pixels.length; i += 4) {
            if (pixels[i] === 239 && pixels[i + 1] === 135 && pixels[i + 2] === 54) orange++
          }
          return orange
        }),
      { intervals: [50] },
    )
    .toBeGreaterThan(40)
  const down = page.getByRole('link', { name: 'Scroll down' })
  await expect(down.locator('svg')).not.toHaveCSS('animation-name', 'none')
  await down.click()
  await expect(page.locator('nav a[href="#how"]:visible')).toHaveAttribute('aria-current', 'location')
  await expect(page.locator('#how')).toBeFocused()
  const demo = page.locator('#how')
  await expect(demo).toBeInViewport({ ratio: 1 })
  const initial = await codes.first().boundingBox()
  expect(initial?.width).toBeGreaterThanOrEqual(160)
  expect(initial?.width).toBeLessThanOrEqual(180)
  for (const step of ['Discover.', 'Scan.', 'Collect.', 'Discover.']) {
    const label = demo.getByText(step, { exact: true })
    await expect(label).toHaveCSS('color', 'rgb(98, 220, 145)', { timeout: 8000 })
    if (step === 'Scan.') {
      const guide = demo.getByText('DR. LIN', { exact: true })
      await expect(guide).toBeVisible()
      const screen = (await demo.getByRole('img', { name: /DarwinDex scanner/ }).boundingBox())!
      const bubble = (await guide.locator('..').boundingBox())!
      expect(bubble.x).toBeGreaterThan(screen.x)
      expect(bubble.x + bubble.width).toBeLessThan(screen.x + screen.width)
      expect(bubble.y).toBeGreaterThan(screen.y + screen.height * 0.35)
      expect(bubble.y + bubble.height).toBeLessThan(screen.y + screen.height * 0.77)
      await expect(demo.getByRole('img', { name: /DarwinDex scanner/ })).toHaveAttribute(
        'src',
        '/scanner-en.webp',
      )
    }
    expect(await codes.first().boundingBox()).toEqual(initial)
  }
  await demo.getByRole('button', { name: 'Pause' }).click()
  await demo.getByText('Collect.', { exact: true }).click()
  const poster = demo.getByRole('img', { name: /Rare capybara card/ }).locator('canvas')
  await expect(poster).toHaveAttribute('width', '1200')
  await expect(poster).toHaveAttribute('height', '1600')
  await expect(poster).toBeInViewport({ ratio: 1 })
  const card = demo.getByRole('img', { name: /Rare capybara card/ })
  await expect(card.locator('button')).toHaveCount(0)
  const illustration = await poster.evaluate((el: HTMLCanvasElement) => el.toDataURL())
  await card.hover()
  await card.click()
  expect(
    await poster.evaluate(
      (el: HTMLCanvasElement, original) => el.toDataURL() === original,
      illustration,
    ),
  ).toBe(true)
  const film = demo.locator('[data-lit]')
  await expect(film).toHaveAttribute('data-lit', 'true')
  await expect(film.locator('[data-animal="capybara"]').first()).toHaveCSS(
    'background-color',
    'rgb(68, 51, 35)',
  )
  await demo.getByRole('button', { name: 'Replay' }).click()
  await expect(demo.getByRole('button', { name: /Discover/ })).toHaveAttribute('aria-pressed', 'true')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect.poll(() => page.evaluate(() => document.getAnimations().length)).toBe(0)
  await expect(forest).toBeHidden()
  for (const width of [1024, 768]) {
    await page.setViewportSize({ width, height: 768 })
    await expect(codes).toHaveCount(2)
  }
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.getByRole('link', { name: 'Animal Secrets', exact: true }).click()
  const quiz = page.locator('#secrets')
  await quiz.getByRole('button', { name: 'Reveal answer' }).click()
  await expect(quiz.locator('#answer')).toContainText('headfirst')
  await expect(quiz.locator('#answer [data-done]')).toHaveAttribute('data-done', 'true')
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await quiz.getByRole('button', { name: 'Next secret' }).click()
  await expect(quiz.locator('#answer')).toBeHidden()
  await expect(quiz.getByRole('heading', { level: 3 })).toContainText('fox')
  const question = quiz.locator('h3 [data-done]')
  await expect(question).toHaveAttribute('data-talking', 'true')
  await question.click()
  await expect(question).toHaveAttribute('data-done', 'true')
  await quiz.getByRole('button', { name: 'Reveal answer' }).click()
  const answer = quiz.locator('#answer [data-done]')
  await expect(answer).toHaveAttribute('data-talking', 'true')
  await answer.click()
  await expect(answer).toHaveAttribute('data-done', 'true')
  await expect(answer).toHaveAttribute('data-talking', 'false')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.getByRole('link', { name: 'Collection', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Collection', exact: true })).toBeInViewport()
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
    const languages = page.getByRole('button', { name: /切换语言/ })
    const menu = page.getByRole('button', { name: '导航菜单' })
    await expect(page.getByRole('link', { name: '开始探索' })).toHaveCount(2)
    const resting = await menu.evaluate((button) => getComputedStyle(button).backgroundColor)
    await expect(menu).toHaveCSS('-webkit-tap-highlight-color', 'rgba(0, 0, 0, 0)')
    await menu.tap()
    await expect(menu).not.toHaveCSS('background-color', resting)
    await menu.tap()
    await expect(menu).toHaveAttribute('aria-expanded', 'false')
    await expect(menu).toHaveCSS('background-color', resting)
    await menu.click()
    await expect(page.getByRole('link', { name: '玩法介绍' })).toBeFocused()
    await page.keyboard.press('ArrowUp')
    await expect(page.getByRole('link', { name: '常见问题', exact: true })).toBeFocused()
    await page.keyboard.press('ArrowDown')
    await expect(page.getByRole('link', { name: '玩法介绍' })).toBeFocused()
    await expect(languages.locator('svg')).toBeVisible()
    await languages.click()
    await expect(page.getByRole('button', { name: '简体中文', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await expect(menu).toHaveAttribute('aria-expanded', 'false')
    await page.keyboard.press('Escape')
    await expect(languages).toBeFocused()
    await languages.click()
    await page.getByRole('button', { name: 'English', exact: true }).click()
    await expect(page.getByRole('button', { name: /Change language/ })).toBeFocused()
    await page.reload()
    await expect(page.getByRole('heading').first()).toContainText('Let’s Go,')
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    await page.getByRole('button', { name: 'Navigation menu' }).click()
    await page.getByRole('link', { name: 'How It Works' }).click()
    await expect(page.getByRole('button', { name: 'Navigation menu' })).toHaveAttribute(
      'aria-expanded',
      'false',
    )
    await expect(page.locator('#how')).toBeFocused()
    await expect(page.locator('#how')).toBeInViewport({ ratio: 1 })
    const demo = page.locator('#how')
    await demo.getByText('Scan.', { exact: true }).click()
    const scanner = demo.getByRole('img', { name: /DarwinDex scanner/ })
    await expect(scanner).toBeInViewport({ ratio: 1 })
    await scanner.dispatchEvent('touchstart', {
      touches: [{ identifier: 1, clientX: 240, clientY: 350 }],
    })
    await scanner.dispatchEvent('touchend', {
      changedTouches: [{ identifier: 1, clientX: 100, clientY: 350 }],
    })
    await expect(demo.getByRole('img', { name: /Rare capybara card/ }).locator('canvas')).toBeVisible()
    await page.getByRole('link', { name: 'DarwinDex', exact: true }).click()
    await expect(page.getByRole('heading', { level: 1 })).toBeInViewport({ ratio: 1 })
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
  await page.getByRole('button', { name: /Change language/ }).click()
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
    const back = doc.getByRole('button', { name: 'Back to About' })
    await expect(back).toBeVisible()
    await expect(doc.locator('header a[href="/terms"]')).toHaveCount(0)
    await expect(doc.locator('button[aria-haspopup=dialog]')).toBeHidden()
    expect(await doc.evaluate(() => document.documentElement.scrollWidth)).toBe(1201)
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
  await expect(page.getByRole('button', { name: /Change language/ })).toBeVisible()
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
    test('public entry translation and layout', async ({ page, browser }, info) => {
      // Inspect the initial HTML without letting hydration correct a wrong language.
      const first = await browser.newPage({ locale, javaScriptEnabled: false })
      try {
        const response = await first.goto(website)
        expect(response?.headers()['cache-control']).toMatch(/s-maxage=[1-9]/)
        expect(first.url()).toBe(website)
        const zh = locale === 'zh-CN'
        await expect(first.locator('h1')).toContainText(zh ? '出发吧！' : 'Let’s Go,')
        await first
          .context()
          .addCookies([{ url: website, name: 'darwindex_language', value: zh ? 'en' : 'zh' }])
        await first.reload()
        await expect(first.locator('html')).toHaveAttribute('lang', zh ? 'en' : 'zh-CN')
        await expect(first.locator('h1')).toContainText(zh ? 'Let’s Go,' : '出发吧！')
        for (const [path, en, chinese] of [
          ['privacy', 'Privacy Policy', '隐私政策'],
          ['terms', 'Terms of Use', '用户协议'],
          ['credits', 'Credits & Attribution', '来源与署名'],
        ] as const) {
          await first.goto(website + path)
          const heading = first.locator('h1')
          await expect(heading).toHaveText(zh ? en : chinese)
          await expect(heading.locator('..')).toHaveText(zh ? en : chinese)
          await expect(first.getByText(/评审稿|DRAFT FOR REVIEW|Draft status/)).toHaveCount(0)
        }
      } finally {
        await first.close()
      }
      await checkEntry(page, info, 'W101', locale === 'zh-CN')
    })
  })
}

async function waitForCardPosition(card: Locator) {
  await card.evaluate(async (el) => {
    await Promise.all(el.getAnimations().map((animation) => animation.finished))
  })
}

// Preserve the scenario ID across the redesign. Now checks that sample groups wrap independently and give focus and scroll back to their opener.
test('sample groups wrap independently and give focus and scroll back to their opener', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.setViewportSize({ width: 1440, height: 960 })
  await page.goto(website)
  await page.getByRole('link', { name: 'Collection', exact: true }).click()
  const dialog = page.getByRole('dialog')
  const deck = page.locator('#collection')
  await expect(deck).toBeInViewport({ ratio: 1 })
  await expect(deck.locator('button[data-offset]')).toHaveCount(5)
  const faces = deck.locator('img[src^="/samples/collection/"]')
  await expect(faces).toHaveCount(5)
  await faces.evaluateAll((images) =>
    Promise.all(images.map((img) => (img as HTMLImageElement).decode())),
  )
  const center = deck.locator('button[aria-current=true]')
  await expect(center).toHaveAccessibleName(/Kingfisher/)
  await deck.getByRole('button', { name: 'Go to Legendary' }).click()
  await expect(center).toHaveAccessibleName(/Legendary/)
  await deck.getByRole('button', { name: 'Go to Rare' }).click()
  await waitForCardPosition(center)
  await center.press('ArrowLeft')
  await expect(center).toHaveAccessibleName(/Rabbit/)
  await expect(center).toBeFocused()
  const duck = deck.getByRole('button', { name: /Mallard/ })
  await waitForCardPosition(duck)
  await duck.click()
  await expect(dialog).not.toBeVisible()
  await expect(duck).toHaveAttribute('aria-current', 'true')
  const y = () => page.evaluate(() => window.scrollY)
  await waitForCardPosition(duck)
  await expect(deck).toBeInViewport({ ratio: 1 })
  const start = await y()
  await duck.press('Enter')
  await expect(dialog).toContainText('01 / 05')
  await expect(dialog.getByRole('button', { name: 'Back to collection' })).toHaveCount(0)
  await expect(dialog).not.toContainText(/official example/i)
  await expect(dialog.getByRole('img')).toHaveAccessibleDescription(/Found by Noah Mar 21, 2026/)
  await expect(dialog.getByRole('img')).toHaveAttribute(
    'src',
    (await duck.locator('img').getAttribute('src'))!,
  )
  const speech = dialog.locator('[data-done]')
  const more = dialog.getByRole('button', { name: 'Tell me more' })
  await expect(speech).toHaveAccessibleName(/blue wing patch/)
  await speech.click()
  await expect(speech).toHaveAttribute('data-done', 'true')
  await more.click()
  await expect(speech).toHaveAccessibleName(/preens/)
  await more.click()
  await expect(speech).toHaveAccessibleName(/soft down/)
  await more.click()
  await expect(speech).toHaveAccessibleName(/blue wing patch/)
  await page.keyboard.press('ArrowLeft')
  await expect(dialog).toContainText('05 / 05')
  await expect(dialog.getByRole('img')).toHaveAccessibleDescription('')
  await expect(dialog).toContainText('???')
  await expect(speech).toHaveAccessibleName(/five gold stars/i)
  await dialog.getByRole('button', { name: 'Another clue' }).click()
  await expect(speech).toHaveAccessibleName(/direction of flight/)
  await expect(dialog).not.toContainText(/Mallard|Anas|Vulpes|Fox|OVR/i)
  await expect(dialog.getByRole('img')).toHaveAccessibleName('??? · Five stars')
  await dialog.getByRole('button', { name: 'Next card' }).click()
  await expect(dialog).toContainText('white ring')
  await page.keyboard.press('ArrowRight')
  await expect(dialog).toContainText('pink')
  await page.mouse.click(25, 25)
  await expect(dialog).toBeVisible()
  await duck.evaluate((button) => button.focus())
  expect(await dialog.evaluate((node) => node.contains(document.activeElement))).toBe(true)
  await page.keyboard.press('Escape')
  await expect(duck).toBeFocused()
  await expect.poll(y).toBe(start)
  await duck.click()
  await dialog.getByRole('button', { name: 'Close', exact: true }).click()
  await expect(duck).toBeFocused()
  await expect.poll(y).toBe(start)
})

test.describe('touch samples', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 884 } })

  test('short vertical swipes reach adjacent sections without reversing', async ({ page, context }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.goto(website)
    await expect(page.locator('main').locator('..')).toHaveAttribute('data-direct', 'true')
    await page.evaluate(() => document.fonts.ready)
    const session = await context.newCDPSession(page)
    const bar = await page.locator('header').evaluate((el) => el.getBoundingClientRect().bottom)
    for (const id of [
      'how',
      'secrets',
      'collection',
      'parents',
      'faq',
      'parents',
      'collection',
      'secrets',
      'how',
    ]) {
      const section = page.locator('#' + id)
      const direction = Math.sign((await section.boundingBox())!.y - bar)
      const trace = await page.evaluateHandle(() => {
        const positions = [scrollY]
        const record = () => positions.push(scrollY)
        window.addEventListener('scroll', record)
        return () => {
          window.removeEventListener('scroll', record)
          return positions
        }
      })
      // Release below half a screen without fling velocity, where native snap prefers the origin.
      for (let i = 0; i <= 5; i++) {
        await session.send('Input.dispatchTouchEvent', {
          type: i === 0 ? 'touchStart' : 'touchMove',
          touchPoints: [{ x: 180, y: 440 - direction * i * 40 }],
        })
      }
      await page.waitForTimeout(120)
      await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      await expect.poll(async () => (await section.boundingBox())!.y).toBe(bar)
      await expect(page.locator('html')).toHaveCSS('scroll-snap-type', 'y mandatory')
      const positions = await trace.evaluate((stop) => stop())
      await trace.dispose()
      for (let i = 1; i < positions.length; i++) {
        expect((positions[i]! - positions[i - 1]!) * direction, id).toBeGreaterThanOrEqual(-1)
      }
    }
  })

  test('swiping the card keeps the original group and rotation preserves the return target', async ({
    page,
    context,
  }) => {
    await page.goto(website)
    await page.getByRole('button', { name: 'Navigation menu' }).tap()
    await page.getByRole('link', { name: 'Collection', exact: true }).tap()
    const deck = page.locator('#collection')
    const session = await context.newCDPSession(page)
    async function swipe(card: Locator) {
      const box = (await card.boundingBox())!
      for (const type of ['touchStart', 'touchMove', 'touchEnd'] as const) {
        const x = box.x + box.width * (type === 'touchStart' ? 0.8 : 0.2)
        await session.send('Input.dispatchTouchEvent', {
          type,
          touchPoints: type === 'touchEnd' ? [] : [{ x, y: box.y + box.height / 2 }],
        })
      }
    }
    const center = deck.locator('button[aria-current=true]')
    await expect(center).toBeInViewport({ ratio: 1 })
    await swipe(center)
    const opener = deck.getByRole('button', { name: /View Epic card/ })
    await expect(opener).toBeVisible()
    const dialog = page.getByRole('dialog')
    await expect(dialog).not.toBeVisible()
    await waitForCardPosition(opener)
    await opener.tap()
    await expect(dialog).toContainText('04 / 05')
    const face = dialog.locator('[data-face]')
    await waitForCardPosition(face)
    await expect(dialog).toHaveAttribute('data-solo', 'false')
    const detailWidth = (await face.boundingBox())!.width
    expect(detailWidth).toBeGreaterThan((await opener.boundingBox())!.width)
    await face.tap()
    await expect(dialog.locator('footer')).toBeHidden()
    expect((await face.boundingBox())!.width).toBeGreaterThan(detailWidth)
    await face.tap()
    await expect(dialog.locator('footer')).toBeVisible()
    await swipe(dialog.getByRole('img'))
    await expect(dialog.locator('[data-done]')).toHaveAccessibleName(/Five gold stars/)
    await page.addStyleTag({ content: 'html{font-size:125%}' })
    await page.setViewportSize({ width: 568, height: 320 })
    await expect(dialog).toContainText('05 / 05')
    for (const button of await dialog.locator('header button,footer button').all()) {
      await expect(button).toBeInViewport({ ratio: 1 })
    }
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await expect(dialog.getByRole('button', { name: 'Another clue' })).toBeInViewport({ ratio: 1 })
    await dialog.getByRole('button', { name: 'Another clue' }).tap()
    await expect(dialog.locator('[data-done]')).toHaveAttribute('data-done', 'true')
    await expect(dialog.locator('[data-done]')).toHaveAccessibleName(/direction of flight/)
    await dialog.getByRole('button', { name: 'Back to collection' }).click()
    await expect(opener).toBeFocused()
    await expect(opener).toBeInViewport()
  })
})

test('FAQ selection and the original footer link survive a round trip through all three drafts', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 960 })
  await page.goto(website)
  await page.getByRole('link', { name: 'FAQ', exact: true }).click()
  const questions = page.locator('#faq button')
  const expanded = page.locator('#faq [aria-expanded=true]')
  await expect(questions).toHaveCount(8)
  const footer = page.locator('#footer')
  const contact = footer.getByRole('link', { name: 'Contact Us' })
  const tooltip = footer.getByRole('tooltip')
  await expect(contact).toHaveAttribute('href', 'mailto:support@darwindex.app')
  await expect(tooltip).toBeHidden()
  await contact.hover()
  await expect(tooltip).toHaveText('support@darwindex.app')
  await page.mouse.move(0, 0)
  await expect(tooltip).toBeHidden()
  await footer.locator('#credits').focus()
  await page.keyboard.press('Tab')
  await expect(contact).toBeFocused()
  await expect(tooltip).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(tooltip).toBeHidden()
  await expect(footer.locator('a[href="#top"]')).toHaveCount(0)
  const copyrightLines = () =>
    footer.locator('small').evaluate((el) => {
      const range = document.createRange()
      range.selectNodeContents(el)
      return new Set(Array.from(range.getClientRects(), (rect) => rect.top)).size
    })
  await page.evaluate(() => document.fonts.ready)
  expect(await copyrightLines()).toBe(1)
  await expect(expanded).toHaveText('Is DarwinDex free?')
  await questions.last().press('Enter')
  await expect(expanded).toHaveText('Does an unsuccessful scan count?')
  await questions.last().press('Space')
  await expect(expanded).toHaveCount(0)
  await questions.last().click()
  await page.getByRole('button', { name: /Change language/ }).click()
  await page.getByRole('button', { name: '简体中文' }).click()
  await expect(expanded).toHaveText('没识别出来也会扣次数吗？')
  expect(await copyrightLines()).toBe(1)
  await expect(footer.getByRole('link', { name: '联系我们' })).toHaveAttribute(
    'href',
    'mailto:support@darwindex.app',
  )
  const privacy = page.getByRole('link', { name: '隐私政策' })
  await privacy.scrollIntoViewIfNeeded()
  await page.evaluate(() => document.fonts.ready)
  const y = await page.evaluate(() => scrollY)
  await privacy.click()
  await expect(page.locator('h1')).toHaveText('隐私政策')
  await expect(page.locator('article')).toContainText('不发送坐标')
  await page.locator('aside button').nth(2).click()
  const chapter = page.locator('article h2').nth(2)
  const chapterTop = () => chapter.evaluate((el) => el.getBoundingClientRect().top)
  const top = await chapterTop()
  await page.locator('header [aria-controls=language]').click()
  await page.locator('#language [lang=en]').click()
  await expect(chapter).toContainText('Optional location')
  await page.evaluate(() => document.fonts.ready)
  await expect.poll(async () => Math.abs((await chapterTop()) - top)).toBeLessThan(2)
  await page.locator('header [aria-controls=language]').click()
  await page.locator('#language [lang=zh-CN]').click()
  await page.getByRole('link', { name: '用户协议' }).click()
  await expect(page.locator('article')).toContainText('30 分钟')
  await page.getByRole('link', { name: '来源与署名' }).click()
  await expect(page.locator('h1')).toHaveText('来源与署名')
  await page.locator('aside button').last().press('Enter')
  await expect(page.locator('h2').last()).toBeFocused()
  await expect(page.locator('aside [aria-current]')).toContainText('更正署名')
  await expect(page.locator('#footer [aria-current=page]')).toHaveText('来源与署名')
  await page.goBack()
  await expect(privacy).toBeFocused()
  await expect(expanded).toHaveText('没识别出来也会扣次数吗？')
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(y)
  await privacy.click()
  await expect(page.locator('h1')).toHaveText('隐私政策')
  await page.goBack()
  await expect(privacy).toBeFocused()
  await expect(expanded).toHaveText('没识别出来也会扣次数吗？')
})

test('mobile contents, independent original licenses and a rotated return preserve the reader’s place', async ({
  page,
}) => {
  await page.goto(website)
  await page.locator('#faq button').last().click()
  const from = page.locator('footer a[href="/credits"]')
  await from.click()
  const contents = page.locator('button[aria-haspopup=dialog]')
  const sheet = page.getByRole('dialog')
  const reading = page.locator('article section').first().getByRole('link')
  await expect(reading).toHaveCount(5)
  for (const item of await reading.all()) {
    const name = await item.locator('i').innerText()
    await expect(item).toHaveAttribute(
      'href',
      'https://animaldiversity.org/accounts/' + name.replace(' ', '_') + '/',
    )
    await expect(item).toHaveAttribute('target', '_blank')
    await expect(item).toHaveAttribute('rel', 'noopener noreferrer')
    await expect
      .poll(() => item.locator('img').evaluate((img: HTMLImageElement) => img.naturalWidth))
      .toBeGreaterThan(0)
  }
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
  await page.getByRole('button', { name: /Change language/ }).click()
  await page.getByRole('button', { name: '简体中文' }).click()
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
  await page.goBack()
  await expect(from).toBeFocused()
  await expect(from).toBeInViewport({ ratio: 1 })
  await expect(page.locator('#faq [aria-expanded=true]')).toHaveText('没识别出来也会扣次数吗？')
})

// Preserve the scenario ID across the redesign. Now checks that direct access at large text keeps the last short chapter selected and returns to the footer.
test('direct access at large text keeps the last short chapter selected and returns to the footer', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 884 })
  await page.goto(website)
  await page.goto(website + 'terms#settings')
  await page.addStyleTag({ content: 'html{font-size:125%}' })
  await expect(page.locator('h1')).toHaveText('Terms of Use')
  const bar = page.locator('[aria-haspopup=dialog]')
  await bar.click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /Account closure and contact/ })
    .click()
  await expect(bar).toHaveAccessibleName(/07 .*Account closure and contact/)
  await expect(page.locator('article h2').last()).toBeFocused()
  await expect(page.locator('#footer [aria-current=page]')).toHaveText('Terms of Use')
  await expect(page.getByRole('button', { name: /Back to/ })).toHaveCount(0)
  await page.getByRole('button', { name: 'Navigation menu' }).click()
  await page.getByRole('link', { name: 'FAQ', exact: true }).click()
  await expect(page.locator('#faq')).toBeInViewport()
  await page.goBack()
  await page.getByRole('link', { name: 'DarwinDex', exact: true }).click()
  await expect(page.locator('#top')).toBeInViewport()
})

for (const path of ['privacy', 'terms']) {
  test(`${path} text and dates match the H5 sign-in dialog in both languages`, async ({
    page,
    context,
    baseURL,
  }) => {
    await page.setViewportSize({ width: 320, height: 568 })
    await page.route('**/v1/player/session', (route) =>
      route.fulfill({
        status: 401,
        headers: {
          'access-control-allow-origin': new URL(baseURL!).origin,
          'access-control-allow-credentials': 'true',
        },
        json: { code: 'unauthorized' },
      }),
    )
    for (const value of ['zh', 'en']) {
      await context.addCookies(
        [website, baseURL!].map((url) => ({ url, name: 'darwindex_language', value })),
      )
      await page.goto(website + path)
      const zh = value === 'zh'
      const privacy = path === 'privacy'
      const title = privacy ? (zh ? '隐私政策' : 'Privacy Policy') : zh ? '用户协议' : 'Terms of Use'
      await expect(page.locator('article h2')).toHaveCount(7)
      await expect(page.locator('aside button').nth(5)).toContainText(
        privacy
          ? zh
            ? '保存与删除'
            : 'Retention and deletion'
          : zh
            ? '照片与卡片分享'
            : 'Photos and sharing',
      )
      const paragraphs = await page.locator('article section p').allTextContents()
      expect(paragraphs[0]).toContain(value === 'zh' ? '最后更新日期' : 'Last updated')
      expect(paragraphs[1]).toContain(value === 'zh' ? '2027 年 1 月 1 日' : 'January 1, 2027')
      expect(paragraphs[2]).toContain(zh ? '亚太地区' : 'Asia-Pacific region')
      expect(paragraphs.join(' ')).toContain('support@darwindex.app')
      await page.goto('/')
      await page.getByRole('link', { name: title }).click()
      const dialog = page.getByRole('dialog')
      await expect(dialog.locator('section p')).toHaveText(paragraphs)
      await page.addStyleTag({ content: 'html{font-size:125%}' })
      await page.evaluate(() => document.fonts.ready)
      const last = dialog.locator('section p').last()
      await last.scrollIntoViewIfNeeded()
      await expect(last).toBeInViewport()
      expect(
        await dialog.locator('[tabindex="0"]').evaluate((el) => el.scrollWidth - el.clientWidth),
      ).toBe(0)
      await dialog.getByRole('button').click()
      await expect(dialog).toBeHidden()
      await expect(page.getByRole('checkbox')).not.toBeChecked()
    }
  })
}

test('delayed demo photos and collection cards keep their previews and recover from failed sources', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  let release!: () => void
  const pending = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route(
    /discovery-|capybara\.|\/samples\/collection\/|\/rare-en\.|kingfisher-walk|forest-bank|valley\.|moonlit/,
    async (route) => {
      await pending
      const path = new URL(route.request().url()).pathname
      if (path.endsWith('.avif') || path.includes('/samples/collection/rare-en.')) return route.abort()
      return route.continue()
    },
  )
  await page.goto(website)
  const photos = page.locator('#how [data-step] picture')
  const center = page.locator('#collection [aria-current=true] picture')
  try {
    await page.getByRole('link', { name: 'Scroll down' }).click()
    await expect(photos).toHaveCount(3)
    for (const photo of await photos.all()) {
      await expect(photo).toHaveCSS('background-image', /url\(/)
      await expect(photo.locator('img')).toHaveCSS('opacity', '0')
      expect((await photo.boundingBox())!.height).toBeGreaterThan(100)
    }
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    const progress = page.locator('#how [aria-pressed=true] > span').last()
    await expect(progress).toHaveCSS('animation-play-state', 'paused')
    await page.emulateMedia({ reducedMotion: 'reduce' })
    for (const id of ['how', 'secrets', 'collection', 'parents', 'faq']) {
      await page.locator('#' + id).evaluate((node) => node.scrollIntoView())
      const section = page.locator('#' + id)
      const background = (id === 'faq' ? section.locator('..') : section)
        .locator('picture[data-scene]')
        .first()
      await expect(background).toHaveCSS('background-image', /url\(/)
      await expect(background.locator('img')).toHaveCSS('opacity', '0')
      expect((await background.boundingBox())!.height).toBeGreaterThan(100)
    }
    await page.locator('#collection').scrollIntoViewIfNeeded()
    await expect(center).toHaveCSS('background-image', /url\(/)
    await expect(center.locator('img')).toHaveCSS('opacity', '0')
  } finally {
    release()
  }
  await expect(photos.locator('img[data-loaded=true]')).toHaveCount(3)
  await expect(page.locator('#parents img[data-loaded=true]')).toHaveAttribute(
    'src',
    '/kingfisher-walk.webp',
  )
  await expect(center.locator('img')).toHaveCSS('opacity', '1')
  const preview = await center.locator('img').evaluate((img: HTMLImageElement) => img.currentSrc)
  await center.click()
  const detail = page.getByRole('dialog').locator('[data-face] picture')
  await expect(detail).toHaveCSS('background-image', `url("${preview}")`)
  await expect(detail.locator('img')).toHaveCSS('opacity', '1')
})
