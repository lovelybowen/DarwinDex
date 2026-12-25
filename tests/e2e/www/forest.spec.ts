import { expect, test } from '@playwright/test'

test('hover leaves the deer drinking, clicks track its head and the rabbit stays grounded', async ({
  page,
}) => {
  const now = new Date('2026-01-01T12:00:00Z')
  await page.clock.install({ time: now })
  await page.clock.pauseAt(new Date(now.getTime() + 1000))
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.setViewportSize({ width: 1440, height: 960 })
  await page.goto('http://127.0.0.1:3043/')
  await page.reload()
  const forest = page.locator('#top canvas')
  await expect(forest).toHaveAttribute('width', '1672')
  await page.clock.runFor(100)
  // Compare the actual responsive poster against the first frame, before idle actions.
  const drift = await forest.evaluate(async (canvas: HTMLCanvasElement) => {
    const image = canvas.parentElement!.querySelector('picture img') as HTMLImageElement
    await image.decode()
    const poster = document.createElement('canvas')
    poster.width = canvas.width
    poster.height = canvas.height
    const ctx = poster.getContext('2d')!
    ctx.drawImage(image, 0, 0, poster.width, poster.height)
    const live = canvas.getContext('2d')!
    return (
      [
        [786, 300, 295, 309],
        [1174, 349, 288, 214],
        [576, 463, 148, 206],
        [669, 186, 125, 108],
        [1430, 430, 192, 198],
        [1370, 222, 146, 112],
      ] as const
    ).map(([x, y, w, h]) => {
      const a = ctx.getImageData(x, y, w, h).data
      const b = live.getImageData(x, y, w, h).data
      let total = 0
      for (let i = 0; i < a.length; i += 4) total += Math.abs(a[i]! - b[i]!)
      return (total * 4) / a.length
    })
  })
  for (const difference of drift) expect(difference).toBeLessThan(15)
  const box = (await forest.boundingBox())!
  const point = (x: number, y: number) =>
    [box.x + (box.width * x) / 1672, box.y + (box.height * y) / 941] as const
  // Sample fur inside each silhouette. Allow for fireflies and changing sunlight.
  const sample = () =>
    forest.evaluate((canvas: HTMLCanvasElement) => {
      const ctx = canvas.getContext('2d')!
      function red(x: number, y: number, w = 30, h = 18) {
        const data = ctx.getImageData(x, y, w, h).data
        let total = 0
        for (let i = 0; i < data.length; i += 4) total += data[i]!
        return total / (w * h)
      }
      return {
        face: red(995, 545),
        feet: red(614, 645),
        ear: red(586, 514),
        raisedEar: red(606, 482),
        hooves: red(932, 561),
        paws: red(1207, 517),
        snout: red(1271, 440),
        squirrelEye: red(1481, 499, 12, 11),
        haunch: red(1501, 594),
        blue: red(733, 232),
        yellow: red(1407, 234, 20, 11),
      }
    })
  const initial = await sample()
  await page.mouse.move(...point(1010, 554))
  await page.clock.runFor(720)
  expect(Math.abs((await sample()).face - initial.face)).toBeLessThan(35)
  await page.mouse.click(...point(1010, 554))
  await page.mouse.click(...point(651, 543))
  await page.mouse.click(...point(1255, 410))
  await page.mouse.click(...point(1520, 544))
  await page.mouse.click(...point(749, 249))
  await page.mouse.click(...point(1439, 283))
  // Sample the fourth nibble pose away from its 500 ms frame boundary.
  await page.clock.runFor(570)
  const active = await sample()
  expect(initial.face - active.face).toBeGreaterThan(60)
  expect(Math.abs(initial.feet - active.feet)).toBeLessThan(35)
  for (const part of ['snout', 'squirrelEye'] as const)
    expect(Math.abs(initial[part] - active[part]), part).toBeGreaterThan(25)
  expect(initial.ear - active.ear).toBeGreaterThan(40)
  expect(active.raisedEar - initial.raisedEar).toBeGreaterThan(40)
  for (const part of ['hooves', 'paws', 'haunch'] as const)
    expect(Math.abs(initial[part] - active[part]), part).toBeLessThan(35)
  for (const bird of ['blue', 'yellow'] as const)
    expect(Math.abs(initial[bird] - active[bird]), bird).toBeGreaterThan(25)
  for (const [x, y] of [
    [653, 435],
    [1573, 451],
  ] as const) {
    await page.mouse.move(...point(x, y))
    await expect(forest).toHaveCSS('cursor', 'pointer')
    await page.mouse.click(...point(x, y))
  }
  await page.clock.runFor(450)
  await page.mouse.move(...point(993, 244))
  await expect(forest).toHaveCSS('cursor', 'pointer')
  await page.mouse.move(...point(1010, 554))
  await expect(forest).not.toHaveCSS('cursor', 'pointer')
  await page.clock.runFor(2700)
  expect(Math.abs((await sample()).face - initial.face)).toBeLessThan(35)
})

test('yellow bird watches the pointer, opens its wings and returns to its original perch', async ({
  page,
}) => {
  const now = new Date('2026-01-01T12:00:00Z')
  await page.clock.install({ time: now })
  await page.clock.pauseAt(new Date(now.getTime() + 1000))
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.setViewportSize({ width: 1440, height: 960 })
  await page.goto('http://127.0.0.1:3043/')
  const forest = page.locator('#top canvas')
  await expect(forest).toHaveAttribute('width', '1672')
  await page.clock.runFor(100)
  const box = (await forest.boundingBox())!
  const point = (x: number, y: number) =>
    [box.x + (box.width * x) / 1672, box.y + (box.height * y) / 941] as const
  const sample = () =>
    forest.evaluate((canvas: HTMLCanvasElement) => {
      const ctx = canvas.getContext('2d')!
      function colors(x: number, y: number, w: number, h: number) {
        const data = ctx.getImageData(x, y, w, h).data
        let gold = 0,
          dark = 0
        for (let i = 0; i < data.length; i += 4) {
          if (data[i]! > 210 && data[i + 1]! > 145 && data[i + 2]! < 70) gold++
          if (data[i]! < 85 && data[i + 1]! < 85 && data[i + 2]! < 105) dark++
        }
        return { gold, dark }
      }
      return {
        left: colors(1390, 264, 64, 38).gold,
        right: colors(1480, 290, 64, 38).gold,
        // The open wing crosses the sunlit gap above the first perch.
        wing: Array.from(ctx.getImageData(1400, 159, 80, 64).data.filter((_, i) => i % 4 === 0)),
        head: colors(1386, 240, 28, 30).dark,
      }
    })
  const rest = await sample()
  await page.mouse.move(...point(1460, 278))
  await page.clock.runFor(320)
  expect((await sample()).head).toBeLessThan(rest.head - 60)
  await page.mouse.click(...point(1440, 275))
  await page.mouse.move(120, 250)
  await page.clock.runFor(160)
  const { wing } = await sample()
  expect(wing.filter((red, i) => Math.abs(red - rest.wing[i]!) > 35).length).toBeGreaterThan(400)
  await page.clock.runFor(1200)
  expect((await sample()).right).toBeGreaterThan(rest.right + 100)
  await page.mouse.click(...point(1521, 303))
  await page.mouse.move(120, 250)
  await page.clock.runFor(1400)
  expect((await sample()).left).toBeGreaterThan(rest.left * 0.8)
})

test('the fawn turns its ears in sequence while its face stays still', async ({ page }) => {
  const now = new Date('2026-01-01T12:00:00Z')
  await page.clock.install({ time: now })
  await page.clock.pauseAt(new Date(now.getTime() + 1000))
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.setViewportSize({ width: 1440, height: 960 })
  await page.goto('http://127.0.0.1:3043/')
  const forest = page.locator('#top canvas')
  await expect(forest).toHaveAttribute('width', '1672')
  await page.clock.runFor(100)
  const box = (await forest.boundingBox())!
  const click = (x: number, y: number) =>
    page.mouse.click(box.x + (box.width * x) / 1672, box.y + (box.height * y) / 941)
  const sample = () =>
    forest.evaluate((canvas: HTMLCanvasElement) => {
      const ctx = canvas.getContext('2d')!
      function pixels(x: number, y: number, w = 54, h = 46) {
        const data = ctx.getImageData(x, y, w, h).data
        return Array.from(data.filter((_, i) => i % 4 === 0))
      }
      return {
        left: pixels(946, 188),
        right: pixels(1045, 188),
        face: pixels(997, 249),
        neck: pixels(990, 425, 32, 38),
        tip: pixels(1045, 430, 53, 41),
      }
    })
  function change(a: number[], b: number[]) {
    return a.reduce((total, v, i) => total + Math.abs(v - b[i]!), 0) / a.length
  }
  const drinking = await sample()
  await page.mouse.move(box.x + (box.width * 1065) / 1672, box.y + (box.height * 453) / 941)
  await page.clock.runFor(455)
  const hover = await sample()
  expect(change(hover.tip, drinking.tip)).toBeGreaterThan(20)
  expect(change(hover.neck, drinking.neck)).toBeLessThan(5)
  await page.clock.runFor(350)
  await click(1010, 554)
  await page.mouse.move(100, 300)
  await page.clock.runFor(550)
  const rest = await sample()
  await page.clock.runFor(195)
  const first = await sample()
  await page.clock.runFor(210)
  const second = await sample()
  expect(change(first.left, rest.left)).toBeGreaterThan(20)
  expect(change(first.right, rest.right)).toBeLessThan(15)
  expect(change(second.right, rest.right)).toBeGreaterThan(20)
  expect(change(second.face, rest.face)).toBeLessThan(15)
  await page.clock.runFor(2070)
  await click(1050, 359)
  await page.mouse.move(100, 300)
  await page.clock.runFor(450)
  expect(change((await sample()).face, rest.face)).toBeLessThan(15)
})

test('resting animals blink independently and the raised fawn closes both eyes', async ({ page }) => {
  const now = new Date('2026-01-01T12:00:00Z')
  await page.clock.install({ time: now })
  await page.clock.pauseAt(new Date(now.getTime() + 1000))
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.setViewportSize({ width: 1440, height: 960 })
  await page.goto('http://127.0.0.1:3043/')
  const forest = page.locator('#top canvas')
  await expect(forest).toHaveAttribute('width', '1672')
  let elapsed = 0
  async function eyes(ms: number) {
    await page.clock.runFor(ms - elapsed)
    elapsed = ms
    return forest.evaluate((canvas: HTMLCanvasElement) => {
      const ctx = canvas.getContext('2d')!
      // Count the dark pupil pixels that disappear behind the upper lid.
      function pupil(x: number, y: number) {
        const data = ctx.getImageData(x - 6, y - 6, 12, 10).data
        let count = 0
        for (let i = 0; i < data.length; i += 4) if (data[i]! < 100) count++
        return count
      }
      return [pupil(1013, 550), pupil(687, 533), pupil(1487, 505), pupil(1003, 264), pupil(1047, 263)]
    })
  }
  const open = await eyes(300)
  for (const [index, ms] of [675, 1210, 2200].entries()) {
    const blink = await eyes(ms)
    for (let i = 0; i < 3; i++) {
      if (i === index) expect(open[i]! - blink[i]!).toBeGreaterThan(30)
      else expect(Math.abs(open[i]! - blink[i]!)).toBeLessThan(22)
    }
    expect(Math.abs(open[index]! - (await eyes(ms + 165))[index]!)).toBeLessThan(22)
  }
  const raised = await eyes(3220)
  const blink = await eyes(3580)
  const awake = await eyes(3800)
  for (const i of [3, 4]) {
    expect(raised[i]! - blink[i]!).toBeGreaterThan(30)
    expect(Math.abs(raised[i]! - awake[i]!)).toBeLessThan(22)
  }
})

test('the portrait painting finishes before animation downloads and a failed sprite falls back', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  const images: string[] = []
  page.on('request', (request) => {
    if (request.url().includes('/forest-')) images.push(request.url())
  })
  await page.route('**/forest-fawn.*.avif', (route) => route.abort())
  const poster = page.waitForResponse('**/forest-portrait-rest.*.avif')
  await page.goto('http://127.0.0.1:3043/')
  expect((await poster).headers()['cache-control']).toContain('immutable')
  await expect(page.locator('#top canvas')).toHaveAttribute('width', '1024')
  expect(images.some((url) => url.endsWith('/forest-fawn.webp'))).toBe(true)
  expect(images.filter((url) => url.includes('-rest.'))).toHaveLength(1)
  const timing = await page.evaluate(() => {
    const assets = performance.getEntriesByType('resource') as PerformanceResourceTiming[]
    return {
      end: assets.find((entry) => entry.name.includes('/forest-portrait-rest.'))!.responseEnd,
      start: Math.min(
        ...assets
          .filter((entry) => /\/forest-(yellow|frames|encounter|fox|rabbit|fawn)/.test(entry.name))
          .map((entry) => entry.startTime),
      ),
    }
  })
  expect(timing.start).toBeGreaterThanOrEqual(timing.end)
})

test('data saver keeps the entry and static WebP fallback without downloading sprites', async ({
  page,
}) => {
  await page.addInitScript(() =>
    Object.defineProperty(navigator, 'connection', { value: { saveData: true } }),
  )
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  const images: string[] = []
  page.on('request', (request) => {
    if (request.url().includes('/forest-')) images.push(request.url())
  })
  await page.route('**/forest-rest.*.avif', (route) => route.abort())
  await page.goto('http://127.0.0.1:3043/')
  await expect(page.locator('main').locator('..')).toHaveAttribute('data-direct', 'false')
  const still = page.locator('#top picture img').last()
  await expect.poll(() => still.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(1672)
  expect(images.some((url) => url.endsWith('/forest-rest.webp'))).toBe(true)
  expect(images.filter((url) => !/forest-(rest\.|dusk\.)/.test(url))).toEqual([])
  await expect(page.getByRole('img', { name: /QR code/ }).first()).toBeVisible()
})
