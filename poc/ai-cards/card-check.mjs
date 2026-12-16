import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs'
import { lab } from './card-data.mjs'
const dest = (path) => new URL(path, lab)
mkdirSync(dest('png/'), { recursive: true, mode: 0o700 })
const browser = await chromium.launch()
try {
  const p = await browser.newPage({ offline: true, viewport: { width: 1440, height: 1020 } })
  p.setDefaultTimeout(3500)
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('request', (r) => {
    if (r.url().startsWith('http')) errors.push(r.url())
  })
  await p.goto(dest('index.html').href)
  await p.evaluate(() => window.loaded)
  const snap = async (name) => p.screenshot({ path: dest(name + '.png').pathname, fullPage: true })
  const text = (selector) => p.locator(selector).textContent()
  const state = () => p.evaluate(() => stage)
  await snap('desktop')
  assert.equal(await p.evaluate(() => tier() === baseTier()), true)
  const count = await p.locator('#sample option').count()
  assert.equal(count, 4)
  const check = async () => {
    assert.equal(await p.locator('#variants').count(), 0)
    const labels = await p.locator('#feature span').allTextContents()
    assert(labels.length >= 1 && labels.length <= 2)
    assert.deepEqual(labels, await p.evaluate(() => current.tags.map((pair) => pair[lang])))
    assert.deepEqual(
      await p.evaluate(() =>
        ['html', '#viewport', '.sheet', '#phone', '.footer', '#chart'].filter((q) => {
          const e = document.querySelector(q)
          return e.scrollWidth > e.clientWidth + 1
        }),
      ),
      [],
    )
    assert(await p.locator('#primary').isVisible())
    assert(
      await p.evaluate(() => {
        const chart = document.querySelector('.split canvas#chart')
        return (
          chart &&
          !document.querySelector('#details [role="meter"]') &&
          chart.getContext('2d').getImageData(180, 180, 1, 1).data[3] > 0 &&
          view().stats.every((v, i) =>
            chart.getAttribute('aria-label').includes('(' + axes[i] + ') ' + v),
          )
        )
      }),
    )
    assert.equal(await p.locator('#thumb').evaluate((el) => el.width), 104)
    assert.equal(
      await p.evaluate(() => $('picture').src === current.art && $('thumb').src === current.art),
      true,
    )
  }
  for (const width of [1440, 390, 320]) {
    await p.setViewportSize({ width, height: width === 1440 ? 1020 : 820 })
    for (let n = 0; n < count; n++) {
      await p.selectOption('#sample', String(n))
      await p.waitForFunction(
        (i) => stage === 'pending' && current === bundle.cards[i] && $('picture').src === current.art,
        n,
      )
      for (const locale of ['zh', 'en']) {
        await p.click('#' + locale)
        await check()
        if (width === 390 && n === 3 && locale === 'en') await snap('mobile')
        if (width !== 1440) continue
        for (let i = 0; i < 5; i++) {
          await p.selectOption('#tier', String(i))
          const out = await p.evaluate(() => {
            const c = $('preview').firstChild
            if (c.width !== 1200 || c.height !== 1600) throw Error('Wrong resolution')
            const ctx = c.getContext('2d')
            const data = ctx.getImageData(0, 0, 1200, 1600).data
            const edge = tiers[tier()][2].toLowerCase()
            function pixel(x, y) {
              const k = (y * 1200 + x) * 4
              return '#' + [...data.slice(k, k + 3)].map((v) => v.toString(16).padStart(2, '0')).join('')
            }
            view().stats.forEach((v, index) => {
              const y = 472 + 4 + index * 116 + 68
              const end = 820 + Math.round((268 * v) / 100)
              if (pixel(end - 1, y) !== '#438eef' || (v < 100 && pixel(end, y) !== '#42536a'))
                throw Error('Share bar mismatch: ' + axes[index])
            })
            for (let x = 20; x < 1180; x++)
              if (pixel(x, 20) !== edge || pixel(x, 1580) !== edge) throw Error('Frame gap')
            for (let y = 20; y < 1580; y++)
              if (pixel(20, y) !== edge || pixel(1180, y) !== edge) throw Error('Frame gap')
            const thumb = document.createElement('canvas')
            thumb.width = 220
            thumb.height = 293
            const gray = thumb.getContext('2d')
            gray.filter = 'grayscale(1)'
            gray.drawImage(c, 0, 0, 220, 293)
            let stars = 0,
              on = false
            for (let x = 56; x <= 164; x++) {
              const light = gray.getImageData(x, 13, 1, 1).data[0] > 82
              if (light && !on) stars++
              on = light
            }
            if (stars !== tier() + 1) throw Error('Stars ' + stars + ' / ' + tier())
            return {
              filename: (current.live ? 'live-' : 'B-') + current.id,
              raw: c.toDataURL().split(',')[1],
            }
          })
          writeFileSync(
            dest('png/' + out.filename + '-' + locale + '-' + (i + 1) + '.png'),
            Buffer.from(out.raw, 'base64'),
            { mode: 0o600 },
          )
        }
      }
    }
  }
  await p.setViewportSize({ width: 1440, height: 1020 })
  await p.selectOption('#sample', '0')
  await p.click('#zh')
  await p.selectOption('#speed', '4')
  await p.click('#replay')
  assert.equal(await state(), 'identify')
  assert(await p.locator('#lin').isHidden())
  assert(await p.locator('#primary').isDisabled())
  await p.waitForSelector('#lin')
  assert.equal(await state(), 'draw')
  assert.equal(
    await p.evaluate(() => {
      const meter = $('meter').getBoundingClientRect()
      return $('lin').getBoundingClientRect().bottom <= meter.top && $('meter').textContent.includes('%')
    }),
    true,
  )
  await p.click('#show')
  assert.match(await text('#message'), /Passer montanus/)
  await snap('guide')
  await p.click('#dismiss')
  await p.waitForSelector('#hint')
  assert(await p.locator('#lin').isHidden())
  await p.waitForFunction(() => stage === 'pending')
  assert.equal(await state(), 'pending')
  await p.click('#fact')
  await p.click('#bubble')
  assert.match(await text('#message'), /栗色/)
  await p.click('#dismiss')
  await p.click('#left')
  assert.equal(await p.locator('#modalActions button').count(), 0)
  await p.click('#close')
  await p.click('#right')
  await p.locator('#modalActions button').first().click()
  assert.equal(await state(), 'pending')
  await p.click('#primary')
  assert.equal(await state(), 'saved')
  await check()
  await p.evaluate(() => {
    current = { ...current, tags: current.tags.slice(0, 1) }
    redraw()
  })
  assert.equal(await p.locator('#feature span').count(), 1)
  await check()
  await p.click('#en')
  await p.fill('#nick', 'Mina')
  await p.click('#original')
  assert(await p.evaluate(() => $('large').src === current.photo))
  await p.click('#close')
  await p.click('#right')
  assert(await p.evaluate(() => $('large').src === renderCard(baseTier()).toDataURL()))
  const [download] = await Promise.all([
    p.waitForEvent('download'),
    p.locator('#modalActions button').last().click(),
  ])
  assert.equal(
    readFileSync(await download.path()).toString('base64'),
    await p.evaluate(() => $('large').src.split(',')[1]),
  )
  await p.click('#close')
  await p.selectOption('#sample', '2')
  await p.click('#left')
  await p.evaluate(() => {
    expires = Date.now() - 1
    countdown()
  })
  assert.equal(await state(), 'saved')
  assert(await p.locator('#modal').isVisible())
  assert.equal(await p.locator('#modalActions button').count(), 0)
  await p.click('#close')
  assert.deepEqual(errors, [])
  console.log('Passed', count, 'records x 2 languages x 5 tiers. Offline flow and PNG export OK.')
} finally {
  await browser.close()
}
