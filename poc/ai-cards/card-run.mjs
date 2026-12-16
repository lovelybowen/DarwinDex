// One supervised two-stage pilot. Offline rehearsal by default. Never resume a billed attempt.
import { chromium } from 'playwright'
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import assert from 'node:assert/strict'
import { cardData, root, lab, input09, verifyCardTrial } from './card-data.mjs'
import { sha } from './individual-trial.mjs'
import { lite } from './recognition-plan.mjs'
const sample = (name) => new URL('09/' + name, root)
const live = process.argv[2] === '--send'
const plans = [
  [
    'identify.mjs',
    '--sample',
    '09',
    '--v4',
    '--none',
    '--card',
    '6a98f18945722b57c790f08cf77b9f2ce7b8cdd3c264ee54ba381d03c9526b60',
  ],
  [
    'draw.mjs',
    '--sample',
    '09',
    '--card',
    'e398974c95309c07752f961d401434f639137b08f92f9742a9754f4846b90371',
  ],
]
const digest = sha(JSON.stringify(plans))
assert(live ? process.argv.length === 4 && process.argv[3] === digest : process.argv.length === 2)
assert(sha(readFileSync(sample('input.jpg'))) === input09)
for (const p of plans) {
  const out = execFileSync(process.execPath, [...p.slice(0, -1), '--plan'], {
    cwd: new URL('.', import.meta.url),
    encoding: 'utf8',
  })
  assert(out.includes(p.at(-1)) && out.includes('offline'))
}
const marker = new URL('started.json', lab)
function run(p) {
  execFileSync(process.execPath, [...p.slice(0, -1), '--send', p.at(-1)], {
    cwd: new URL('.', import.meta.url),
    stdio: 'inherit',
  })
}
const b = await chromium.launch()
try {
  const page = await b.newPage({ offline: true, viewport: { width: 1440, height: 984 } })
  const errors = []
  page.on('pageerror', (err) => errors.push(err.message))
  await page.goto(new URL('index.html', lab).href)
  await page.evaluate(() => window.loaded)
  await page.selectOption('#sample', { label: '09 · 树麻雀 · B 版' })
  await page.waitForFunction(() => stage === 'pending' && current.id === '09' && !current.live)
  assert.deepEqual(errors, [])
  if (live) {
    assert(
      !existsSync(sample('card-v4-none-' + lite + '.started.json')) &&
        !existsSync(sample('v07-nb3-1k-card.started.json')),
    )
    writeFileSync(marker, JSON.stringify({ digest, start: new Date().toISOString() }), {
      flag: 'wx',
      mode: 0o600,
    })
  }
  assert(await page.locator('#primary').isVisible())
  const start = performance.now()
  await page.evaluate(() => replay(true))
  if (live) run(plans[0])
  const r = JSON.parse(readFileSync(sample((live ? 'card-' : '') + 'v4-none-' + lite + '.json')))
  if (live) verifyCardTrial(r, input09, 'Passer montanus')
  const display = r.decision.display
  assert(display && display.scientificName === 'Passer montanus')
  await page.evaluate((d) => guideStage(d), display)
  const guideAt = Math.round(performance.now() - start)
  if (live) run(plans[1])
  const data = cardData('09', live)
  await page.evaluate((row) => readyCard(row), data)
  const elapsed = Math.round(performance.now() - start)
  assert.deepEqual(errors, [])
  assert.equal(await page.locator('#picture').evaluate((img) => img.naturalWidth), 1024)
  assert.equal(await page.locator('#latin').innerText(), display.scientificName)
  if (live) {
    const image = sha(Buffer.from(data.art.split(',')[1], 'base64'))
    writeFileSync(new URL('timing.json', lab), JSON.stringify({ image, guideAt, elapsed }, null, 2), {
      flag: 'wx',
      mode: 0o600,
    })
    console.log({ guideAt, elapsed, cost: data.recognitionCost + data.artCost })
  } else {
    await page.screenshot({ path: new URL('dry.png', lab).pathname })
    console.log('Offline checks passed. Plan', digest)
  }
} finally {
  await b.close()
}
