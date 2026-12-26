import { expect, test } from '@playwright/test'

test.use({ locale: 'zh-CN', hasTouch: true, viewport: { width: 390, height: 844 } })

test('hero rotates in place, pauses offscreen and supports reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('http://127.0.0.1:3043/')
  const hero = page.locator('#top')
  const story = hero.locator('p[aria-hidden="false"]')
  const entry = hero.getByRole('link', { name: '开始探索' })
  await expect(hero.locator('[data-running]')).toHaveAttribute('data-running', 'true')
  await page.evaluate(() => document.fonts.ready)
  const position = await entry.boundingBox()
  for (const phrase of ['童年时光', '慢慢长大', '又认识了一次']) {
    await expect(story).toContainText(phrase)
    expect(await entry.boundingBox()).toEqual(position)
    await story.evaluate((el) => el.getAnimations({ subtree: true }).forEach((a) => a.finish()))
  }
  await expect(story).toContainText('童年时光')
  await hero.locator('a[href="#how"]').tap()
  await expect(story.locator('span > span').first()).toHaveCSS('animation-play-state', 'paused')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(story.locator('span > span').first()).toHaveCSS('animation-name', 'none')
})

test('each down arrow leads to the next section and the FAQ ends the sequence', async ({ page }) => {
  await page.goto('http://127.0.0.1:3043/')
  let section = page.locator('#top')
  for (const id of ['how', 'secrets', 'collection', 'parents', 'faq']) {
    const down = section.locator('a[href="#' + id + '"]')
    await expect(down).toBeInViewport({ ratio: 1 })
    await expect(down.locator('svg')).toHaveCSS('animation-name', 'none')
    await down.tap()
    section = page.locator('#' + id)
    await expect(section).toBeFocused()
  }
  await expect(section.locator('a[href^="#"]')).toHaveCount(0)
})

test('the letter keeps its closing, signature and privacy note accessible on short phones', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.goto('http://127.0.0.1:3043/#parents')
  const letter = page.locator('#parents')
  await expect(letter.getByRole('heading')).toHaveText('趁他还愿意，拉着你去看一只蚂蚁。')
  const note = letter.locator('small')
  await page.evaluate(() => document.fonts.ready)
  await page.mouse.move(160, 300)
  await page.mouse.wheel(0, 600)
  await expect(letter.getByText('但你们还记得，那天是一起去的。')).toBeInViewport({ ratio: 1 })
  await expect(letter.getByText('—— DarwinDex 团队')).toBeInViewport({ ratio: 1 })
  await expect(note).toContainText('由成年人登录和拍摄。分享图不含原照和坐标。')
  await expect(note).toBeInViewport({ ratio: 1 })
  await letter.locator('a[href="#faq"]').tap()
  await expect(page.locator('#faq')).toBeFocused()
})

test('homepage music loads only on request and remembers the choice', async ({ page }) => {
  const requests: string[] = []
  page.on('request', (req) => {
    if (req.url().endsWith('.mp3')) requests.push(req.url())
  })
  await page.goto('http://127.0.0.1:3043/')
  const toggle = page.getByRole('button', { name: /背景音乐/ })
  const audio = page.locator('audio')
  await expect(page.locator('#top [data-running]')).toHaveAttribute('data-running', 'true')
  await expect(toggle).toHaveAttribute('aria-pressed', 'false')
  await expect(audio).toHaveJSProperty('src', '')
  expect(requests).toHaveLength(0)
  await toggle.tap()
  await expect.poll(() => audio.evaluate((el: HTMLAudioElement) => el.currentTime)).toBeGreaterThan(0)
  expect(requests.length).toBeGreaterThan(0)
  await expect(audio).toHaveJSProperty('loop', true)
  expect(await page.evaluate(() => localStorage.getItem('darwindex_music'))).toBe('on')
  await expect(toggle).toHaveAttribute('aria-pressed', 'true')
  await toggle.press('Space')
  await expect(audio).toHaveJSProperty('paused', true)
  await page.reload()
  await expect(page.locator('#top [data-running]')).toHaveAttribute('data-running', 'true')
  await expect(audio).toHaveJSProperty('src', '')
})
