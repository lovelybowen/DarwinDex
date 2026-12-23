import { expect, test } from '@playwright/test'

test.use({ hasTouch: true, viewport: { width: 390, height: 884 } })

test('the forest responds locally and stops while typing, reading or reducing motion', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  const time = new Date('2026-01-01T12:00:00Z')
  await page.clock.install({ time })
  await page.clock.pauseAt(new Date(time.getTime() + 1000))
  const requests: string[] = []
  page.on('request', (request) => {
    if (request.url().includes('/v1/') && !request.url().endsWith('/player/session'))
      requests.push(request.url())
  })
  await page.goto('/')
  const canvas = page.locator('#email canvas')
  await expect(canvas).toBeVisible()
  const box = (await canvas.boundingBox())!
  const tap = (x: number, y: number) =>
    page.touchscreen.tap(box.x + (x * box.width) / 1024, box.y + (y * box.height) / 1536)
  const sample = (x: number, y: number, size = 16) =>
    canvas.evaluate(
      (el, [left, top, width]: [number, number, number]) => {
        const context = (el as HTMLCanvasElement).getContext('2d')!
        return Array.from(context.getImageData(left, top, width, width).data)
      },
      [x, y, size] as [number, number, number],
    )
  const falls = () => sample(557, 753, 36)
  await expect
    .poll(async () => {
      await page.clock.runFor(50)
      return (await falls()).some(Boolean)
    })
    .toBe(true)

  const sleeping = await sample(684, 521)
  await tap(690, 543)
  await tap(160, 645)
  await tap(909, 712)
  await tap(230, 341)
  await tap(865, 361)
  await tap(943, 884)
  await tap(576, 879)
  await page.clock.runFor(580)
  expect(await sample(684, 521)).not.toEqual(sleeping)
  // New silhouettes cover the raised ears, lifted nut and both outer perches.
  for (const [x, y] of [
    [184, 551],
    [858, 680],
    [122, 323],
    [948, 387],
  ] as const) {
    const pixels = await sample(x, y)
    expect(pixels.filter((value, i) => i % 4 === 3 && value === 255).length).toBeGreaterThan(60)
  }
  // The third tap launches the fish above the surface, in front of the waterfall.
  await tap(530, 900)
  await tap(530, 900)
  await tap(530, 900)
  await page.clock.runFor(380)
  const fish = await sample(500, 816, 52)
  expect(
    fish.some((r, i) => i % 4 === 0 && r === 239 && fish[i + 1] === 135 && fish[i + 2] === 54),
  ).toBe(true)
  await tap(322, 475)
  await page.clock.runFor(700)
  expect((await sample(429, 330)).filter((v, i) => i % 4 === 3 && v === 255).length).toBeGreaterThan(200)

  const email = page.getByLabel('Email', { exact: true })
  await email.fill('reader@example.test')
  const paused = await falls()
  await page.clock.runFor(600)
  expect(await falls()).toEqual(paused)
  await page.getByRole('link', { name: 'Privacy Policy' }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  const reading = await falls()
  await page.clock.runFor(600)
  expect(await falls()).toEqual(reading)
  await page.getByRole('button', { name: 'Close' }).click()
  await expect(page.getByRole('dialog')).toBeHidden()
  await page.clock.runFor(400)
  expect(await falls()).not.toEqual(reading)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(canvas).toBeHidden()
  await expect(email).toHaveValue('reader@example.test')
  await expect(page.getByRole('checkbox')).not.toBeChecked()
  await expect(page.getByRole('button', { name: 'Email me a code' })).toBeDisabled()
  expect(requests).toEqual([])
})

test('static sign-in needs no animation download and survives a missing atlas', async ({ page }) => {
  let downloads = 0
  await page.route('**/forest-frames.webp', (route) => {
    downloads++
    return route.abort()
  })
  await page.goto('/')
  const canvas = page.locator('#email canvas')
  await expect(canvas).toHaveCount(1)
  await expect(canvas).toBeHidden()
  await page.setViewportSize({ width: 844, height: 390 })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await expect(canvas).toBeHidden()
  expect(downloads).toBe(0)
  await page.setViewportSize({ width: 320, height: 650 })
  await expect.poll(() => downloads).toBe(1)
  await expect(page.getByRole('img', { name: 'Woodland animals at sunrise' })).toBeVisible()
  await page.getByLabel('Email', { exact: true }).fill('reader@example.test')
  await page.getByRole('checkbox').check()
  await expect(page.getByRole('button', { name: 'Email me a code' })).toBeEnabled()
})

test('sending a code keeps the forest mounted and the blue bird delivers one letter', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.route('**/auth/challenges', (route) =>
    route.fulfill({ json: { challengeId: 'mail', resendAfter: 60, expiresIn: 600 } }),
  )
  await page.goto('/login')
  const canvas = page.locator('canvas')
  const original = await canvas.elementHandle()
  const hasLetter = () =>
    canvas.evaluate((el: HTMLCanvasElement) => {
      const pixels = el.getContext('2d')!.getImageData(155, 150, 210, 180).data
      let count = 0
      for (let i = 0; i < pixels.length; i += 4) {
        if (pixels[i] === 255 && pixels[i + 1] === 242 && pixels[i + 2] === 189) count++
      }
      return count > 300
    })
  await expect
    .poll(() =>
      canvas.evaluate((el: HTMLCanvasElement) =>
        el.getContext('2d')!.getImageData(557, 753, 36, 36).data.some(Boolean),
      ),
    )
    .toBe(true)
  await page.locator('#address').fill('forest@example.test')
  await page.locator('#consent').check()
  await page.locator('footer button').click()
  await expect(page.getByLabel('Digit 1 of 6')).toBeFocused()
  await expect.poll(hasLetter, { intervals: [50], timeout: 2000 }).toBe(true)
  await expect.poll(hasLetter).toBe(false)
  await page.getByRole('button', { name: 'Change email' }).click()
  await page.getByRole('button', { name: 'Enter code' }).click()
  await expect(page.getByLabel('Digit 1 of 6')).toBeFocused()
  expect(await canvas.evaluate((el, old) => el === old, original)).toBe(true)
  expect(await hasLetter()).toBe(false)
})
