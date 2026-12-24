import { point, range, checkMap, type Layers } from '../../helpers/map'
import { whileHeld } from '../../helpers/concurrency'
import { defaultProfile } from '../../fixtures/growth'
import { test, expect, type Page } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import type { components } from '@darwindex/contracts/player'
import sharp from 'sharp'

type Grid = components['schemas']['DexPage']
type Card = components['schemas']['DexCard']
async function openDex(
  page: Page,
  paused = false,
  layers?: (newest: boolean) => Layers & { rarity?: Card['rarity'] },
  paginate = false,
) {
  const player = {
    id: randomUUID(),
    nickname: 'Scout',
    email: 'scout@example.test',
    avatar: 'fox',
    timeZone: 'UTC',
  }
  await page.route('**/v1/player/profile', (r) => r.fulfill({ json: defaultProfile }))
  const slot = randomUUID(),
    unknown = randomUUID(),
    older = randomUUID(),
    latest = randomUUID()
  const commonName = { en: 'Domestic Dog', zh: '家犬' }
  const reads: string[] = []
  const requests: URLSearchParams[] = []
  const pending = new Set([older, latest])
  const base = {
    available: !paused,
    rarity: 'rare',
    key: slot,
    copies: 2,
    coverId: latest,
    commonName,
    silhouette: 'quadruped',
    clue: null,
  } as const
  const hidden = {
    key: unknown,
    available: true,
    rarity: 'uncommon',
    copies: 0,
    coverId: null,
    commonName: null,
    silhouette: 'fish',
    silhouettePng: (
      await sharp({ create: { width: 40, height: 40, channels: 3, background: 'black' } })
        .png()
        .toBuffer()
    ).toString('base64'),
    unread: false,
    clue: { en: 'Watch the reeds.', zh: '看看芦苇丛。' },
  } as const
  await page.route('**/v1/player/session', (r) => r.fulfill({ json: { player } }))
  await page.route('**/v1/player/scanner?*', (r) =>
    r.fulfill({ json: { allowance: 5, remaining: 4, active: null, restriction: null } }),
  )
  await page.route('**/v1/player/dex?*', (r) => {
    const q = new URL(r.request().url()).searchParams
    requests.push(q)
    const showPaused = q.get('section') === 'paused'
    const dog = { ...base, unread: pending.size > 0 }
    return r.fulfill({
      json: {
        serverTime: new Date().toISOString(),
        section: showPaused ? 'paused' : 'open',
        nextDeadline: null,
        next: paginate && !q.has('after') ? 'next' : null,
        openSpecies: paused ? 1 : 2,
        collectedSpecies: paused ? 0 : 1,
        pausedSpecies: paused ? 1 : 0,
        unread: pending.size > 0,
        order: 'recent',
        restart: false,
        entries:
          q.has('after') || q.get('category') === 'birds'
            ? []
            : showPaused
              ? [dog]
              : paused
                ? [hidden]
                : [dog, hidden],
      } satisfies Grid,
    })
  })
  await page.route('**/dex/' + slot + '/cards*', (r) => {
    const id = new URL(r.request().url()).searchParams.get('cardId') ?? latest
    const newest = id === latest
    return r.fulfill({
      json: {
        id,
        rarity: 'common',
        ...layers?.(newest),
        foundOn: newest ? '2026-12-16' : '2026-12-15',
        nickname: 'Scout',
        copies: 2,
        position: newest ? 1 : 2,
        previous: newest ? older : latest,
        next: newest ? older : latest,
        stats: [58, 62, 44, 86, 65, 72],
        introduction: commonName,
        fact: { en: 'Look closer.', zh: '仔细看。' },
        identification: {
          commonName,
          scientificName: 'Canis familiaris',
          traits: [{ en: newest ? 'Short legs' : 'Golden coat', zh: '特征' }],
          guide: {
            en: newest ? 'Watch those little legs.' : 'Watch the golden coat.',
            zh: '认真观察。',
          },
        },
      } satisfies Card,
    })
  })
  for (const [index, id] of [older, latest].entries()) {
    const art = await sharp('tests/fixtures/01D.png')
      .resize(128 + index)
      .png()
      .toBuffer()
    const photo = await sharp(art)
      .resize(70 + index)
      .jpeg()
      .toBuffer()
    await page.route('**/cards/' + id + '/illustration', (r) =>
      r.fulfill({ contentType: 'image/png', body: art }),
    )
    await page.route('**/cards/' + id + '/original', (r) =>
      r.fulfill({ contentType: 'image/jpeg', body: photo }),
    )
    await page.route('**/cards/' + id + '/original?verify=1', (r) => r.fulfill({ status: 204 }))
    await page.route('**/cards/' + id + '/read', (r) => {
      expect(r.request().method()).toBe('POST')
      reads.push(id)
      pending.delete(id)
      return r.fulfill({ json: { unread: pending.size > 0 } })
    })
  }
  await page.goto('/')
  await page.getByRole('button', { name: /^(DEX|图鉴)$/ }).click()
  await expect(page.locator('article').first()).toBeVisible()
  return { slot, older, latest, reads, requests, pending, player }
}

test('Dex shows shared tracks for list and pagination waits without replacing existing cards', async ({
  page,
}) => {
  await openDex(page, false, undefined, true)
  const tracks = page.getByRole('status').filter({ hasText: 'Loading' })
  await whileHeld(async (release) => {
    await page.route(
      '**/dex?*',
      async (route) => {
        await release
        await route.fallback()
      },
      { times: 1 },
    )
    await page.getByRole('button', { name: /^Sort by/ }).click()
    await page.getByRole('group', { name: 'Sort by' }).getByRole('button', { name: 'OVR' }).click()
    await expect(tracks).toBeVisible()
    await expect(tracks.locator('svg').first()).toBeVisible()
  })
  await expect(page.locator('article')).toHaveCount(2)
  await expect(tracks).toHaveCount(0)
  await whileHeld(async (release) => {
    await page.route(
      '**/dex?*',
      async (route) => {
        await release
        await route.fallback()
      },
      { times: 1 },
    )
    await page.getByRole('button', { name: 'Load more' }).click()
    await expect(tracks).toBeVisible()
    await expect(page.locator('article')).toHaveCount(2)
  })
  await expect(tracks).toHaveCount(0)
})

test('Dex browser filters, resets an empty result and presents an anonymous clue without acknowledging any card', async ({
  page,
}) => {
  const { requests, reads } = await openDex(page)
  await expect(page.getByText('NEW')).toBeVisible()
  await expect(page.getByRole('searchbox')).toHaveCount(0)
  const sort = page.getByRole('button', { name: /^Sort by/ })
  await expect(page.getByRole('combobox')).toHaveCount(0)
  await sort.click()
  const orders = page.getByRole('group', { name: 'Sort by' })
  await expect(orders.getByRole('button', { name: 'Recent' })).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('Escape')
  await expect(orders).toHaveCount(0)
  await expect(sort).toBeFocused()
  await sort.click()
  await orders.getByRole('button', { name: 'OVR' }).click()
  await expect(orders).toHaveCount(0)
  await page.getByRole('button', { name: 'Filters', exact: true }).click()
  const panel = page.getByRole('dialog')
  await expect(panel.getByRole('combobox')).toHaveCount(0)
  for (const name of ['Collected', 'Rare', 'Birds'])
    await panel.getByRole('button', { name, exact: true }).click()
  await panel.getByRole('button', { name: 'APPLY' }).click()
  await expect(page.getByRole('heading', { name: 'No matching species' })).toBeVisible()
  expect(Object.fromEntries(requests.at(-1)!)).toMatchObject({
    collection: 'collected',
    category: 'birds',
    rarity: 'rare',
    sort: 'ovr',
  })
  await expect(page.getByRole('button', { name: 'CLEAR FILTERS' })).toHaveCount(0)
  const query = page.getByRole('button', { name: 'Filters (3)' })
  await query.click()
  await panel.getByRole('button', { name: 'Reset' }).click()
  await panel.getByRole('button', { name: 'Close' }).click()
  await expect(query).toBeFocused()
  await query.click()
  await expect(panel.getByRole('button', { name: 'Birds' })).toHaveAttribute('aria-pressed', 'true')
  await panel.getByRole('button', { name: 'Reset' }).click()
  await panel.getByRole('button', { name: 'APPLY' }).click()
  await expect(sort).toHaveText('OVR')
  await page.locator('article button').nth(1).click()
  await expect(panel.locator('img')).toHaveAttribute('src', '/lin.webp')
  await expect(panel).not.toContainText('???')
  await panel.getByRole('button', { name: 'Show all' }).click()
  await expect(panel).toContainText('Watch the reeds.')
  await expect(panel).not.toContainText(/Dog|eagle|Canis/)
  await expect(page.locator('article button').nth(1)).toHaveAttribute('aria-expanded', 'true')
  await panel.getByRole('button', { name: 'Close' }).click()
  const silhouette = page.locator('article button').nth(1)
  await expect(silhouette).toBeFocused()
  await silhouette.click()
  await page.keyboard.press('Escape')
  await expect(panel).toHaveCount(0)
  await expect(page.getByText('NEW')).toBeVisible()
  expect(reads).toEqual([])
})

test('Dex browser displays the latest individual first, follows a swipe and reads only the displayed card', async ({
  page,
}) => {
  const { slot, older, latest, reads } = await openDex(page)
  const dex = page.getByRole('button', { name: 'DEX', exact: true })
  await expect(dex).toHaveAccessibleDescription('New collection')
  const dog = page.getByRole('button', { name: /Domestic Dog/ })
  const silhouette = page.getByRole('button', { name: /[?]{3}/ }).locator('img')
  async function expectGrid() {
    await expect(dog.getByText('RARE', { exact: true })).toBeVisible()
    await expect(dog.locator('img')).toBeVisible()
    await expect(dog.locator('img')).toHaveJSProperty('naturalWidth', 129)
    await expect(silhouette).toBeVisible()
    await expect(silhouette).toHaveJSProperty('naturalWidth', 40)
  }
  await expectGrid()
  expect(reads).toEqual([])
  await dog.click()
  await expect(page.getByText('COMMON', { exact: true })).toBeVisible()
  await expect(page.getByText('1/2', { exact: true })).toBeVisible()
  await expect(page.getByText('Short legs')).toBeVisible()
  await expect(page.getByText('OVR 65')).toBeVisible()
  await expect.poll(() => reads).toEqual([latest])
  await expect(dex).toHaveAccessibleDescription('New collection')
  await dex.click()
  await expect(page.getByText('NEW')).toBeVisible()
  await dog.click()
  await expect.poll(() => reads).toEqual([latest, latest])
  const img = page.getByRole('button', { name: 'PIXEL ART' })
  await img.evaluate((el) => {
    const touch = (type: string, x: number) => {
      const point = new Touch({ identifier: 1, target: el, clientX: x, clientY: 110 })
      el.dispatchEvent(
        new TouchEvent(type, {
          bubbles: true,
          touches: type === 'touchstart' ? [point] : [],
          changedTouches: [point],
        }),
      )
    }
    touch('touchstart', 240)
    touch('touchend', 50)
  })
  await expect(page.getByText('2/2', { exact: true })).toBeVisible()
  await expect(page.getByText('Golden coat')).toBeVisible()
  await expect(page.getByText('OVR 65')).toBeVisible()
  await expect(
    page.getByRole('img', { name: 'HP 58, PWR 62, DEF 44, MOB 86, INT 65, STL 72' }),
  ).toBeVisible()
  await expect(page.getByText('Dec 15, 2026', { exact: false })).toBeVisible()
  await expect.poll(() => reads).toEqual([latest, latest, older])
  await expect(dex).toHaveAccessibleDescription('')
  await expect(img.locator('img')).toHaveJSProperty('naturalWidth', 128)
  await page.getByText('View original photo').click()
  const panel = page.getByRole('dialog')
  await expect(panel.locator('img')).toHaveJSProperty('naturalWidth', 70)
  await panel.getByRole('button', { name: 'CLOSE', exact: true }).click()
  await page.getByText('Ask Dr. Lin').click()
  const guide = page.getByRole('region', { name: 'Dr. Lin' })
  await expect(guide).toContainText('Watch the golden coat.')
  await page.getByRole('button', { name: 'Previous card' }).click()
  await expect(guide).toHaveCount(0)
  await expect(page.getByText('Ask Dr. Lin')).toBeVisible()
  await expect(page.getByText('Short legs')).toBeVisible()
  await expect(dex).not.toHaveAttribute('aria-description', 'New collection')
  await dex.click()
  await expectGrid()
  await expect(page.getByText('NEW')).toHaveCount(0)
  await page.goBack()
  await expect(page.getByText('Short legs')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Next card' })).toBeVisible()
  await page.getByRole('button', { name: 'Next card' }).click()
  await expect(page.getByText('Golden coat')).toBeVisible()
  await expect(page).toHaveURL('/dex/' + slot + '/cards/' + older)
  await page.reload()
  await expect(page.getByText('Golden coat')).toBeVisible()
})

test('Dex browser keeps failed opens unread and returns a paused card to the paused list', async ({
  page,
}) => {
  const { latest, reads } = await openDex(page, true)
  await page.getByRole('button', { name: /Paused species/ }).click()
  await expect(page).toHaveURL('/dex/paused')
  await expect(page.getByRole('heading', { name: 'Paused species' })).toBeVisible()
  await page.locator('article img').waitFor()
  await page.route('**/cards/' + latest + '/illustration', (r) => r.abort(), { times: 1 })
  await page.getByRole('button', { name: /View cards/ }).click()
  await expect(page.getByText('Could not load this card.')).toBeVisible()
  expect(reads).toHaveLength(0)
  await page.getByRole('button', { name: 'Retry' }).click()
  await expect.poll(() => reads).toEqual([latest])
  await page.getByRole('button', { name: 'DEX', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Paused species' })).toBeVisible()
  await page.getByRole('button', { name: 'BACK TO DEX' }).click()
  await expect(page.getByRole('button', { name: /^Filters$/ })).toBeVisible()
})

for (const english of [true, false])
  test(
    'Dex browser keyboard, enlarged text and narrow filter controls ' + (english ? 'en' : 'zh'),
    async ({ page, context }) => {
      if (!english)
        await context.addCookies([{ name: 'darwindex_language', value: 'zh', url: 'http://127.0.0.1' }])
      await openDex(page)
      await page.evaluate(() => (document.documentElement.style.fontSize = '125%'))
      for (const [width, height] of [
        [320, 568],
        [640, 320],
      ] as const) {
        await page.setViewportSize({ width, height })
        const open = page.getByRole('button', { name: /^(Filters|筛选)$/ })
        await open.focus()
        await page.keyboard.press('Enter')
        const panel = page.getByRole('dialog')
        await expect(panel).toBeVisible()
        const birds = panel.getByRole('button', { name: /Birds|鸟类/ })
        await birds.click()
        await panel.getByRole('button', { name: /Reset|重置/ }).click()
        await expect(birds).toHaveAttribute('aria-pressed', 'false')
        expect(await panel.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
        await page.keyboard.press('Escape')
        await expect(panel).toHaveCount(0)
        await expect(open).toBeFocused()
      }
    },
  )

test('Dex browser follows read changes on another device while the same detail stays open', async ({
  page,
}) => {
  await page.clock.install()
  const { pending, older, reads } = await openDex(page)
  await page.locator('article button').first().click()
  const dex = page.getByRole('button', { name: 'DEX', exact: true })
  await expect(page.getByText('1/2', { exact: true })).toBeVisible()
  await expect.poll(() => reads.length).toBe(1)
  await expect(dex).toHaveAttribute('aria-description', 'New collection')
  pending.clear()
  await page.clock.fastForward(61000)
  await expect(dex).not.toHaveAttribute('aria-description', 'New collection')
  pending.add(older)
  await page.clock.fastForward(61000)
  await expect(dex).toHaveAttribute('aria-description', 'New collection')
  expect(reads).toHaveLength(1)
})

test('Dex browser does not reuse a private photo after access is revoked', async ({ page }) => {
  const { latest } = await openDex(page)
  const original = page.getByText('View original photo')
  await page.locator('article button').first().click()
  await original.click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.locator('img')).toHaveJSProperty('naturalWidth', 71)
  await dialog.getByRole('button', { name: 'CLOSE' }).click()
  await expect(original).toBeFocused()
  await page.getByRole('button', { name: 'PIXEL ART' }).click()
  await expect(dialog.locator('img')).toHaveJSProperty('naturalWidth', 129)
  await expect(dialog).toHaveText('CLOSE')
  await page.keyboard.press('Escape')
  await page.route('**/cards/' + latest + '/original', (r) =>
    r.fulfill({ status: 403, json: { code: 'forbidden', retryable: false } }),
  )
  await original.click()
  await expect(page.getByLabel('Email', { exact: true })).toBeEnabled()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByText('Short legs')).toHaveCount(0)
})

test('card details release a held original when the owned card is removed', async ({ page }) => {
  await page.clock.install()
  const { latest } = await openDex(page)
  await page.locator('article button').first().click()
  await page.getByText('View original photo').click()
  const panel = page.getByRole('dialog')
  await expect(panel.locator('img')).toHaveJSProperty('naturalWidth', 71)
  await page.route('**/cards/' + latest + '/original?verify=1', (r) =>
    r.fulfill({ status: 404, json: { code: 'not_found', retryable: false } }),
  )
  await page.clock.fastForward(11000)
  await expect(panel).toHaveCount(0)
  await expect(page.getByText('Short legs')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'SHARE' })).toHaveCount(0)
})

test('card details replace a corrupt original with a working retry', async ({ page }) => {
  const { latest } = await openDex(page)
  await page.locator('article button').first().click()
  await page.route(
    '**/cards/' + latest + '/original',
    (r) => r.fulfill({ contentType: 'image/jpeg', body: 'unreadable' }),
    { times: 1 },
  )
  await page.getByText('View original photo').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Retry', exact: true }).click()
  await expect(dialog.locator('img')).toHaveJSProperty('naturalWidth', 71)
})

test('profile nickname updates an already open card without reissuing or remarking it', async ({
  page,
}) => {
  const { reads } = await openDex(page)
  let owner = ''
  page.on('request', (req) => {
    if (req.url().includes('/v1/player/dex/')) owner = req.headers()['x-player-id']!
  })
  await page.locator('article button').first().click()
  await expect(page.getByText('Scout', { exact: true })).toBeVisible()
  await expect.poll(() => reads.length).toBe(1)
  await page.route('**/v1/player/profile', (r) =>
    r.fulfill({ json: { ...defaultProfile, nickname: 'Rowan' } }),
  )
  await page.evaluate((id) => {
    const channel = new BroadcastChannel('profile.' + id)
    channel.postMessage('changed')
    channel.close()
  }, owner)
  await expect(page.getByText('Rowan', { exact: true })).toBeVisible()
  await expect(page.getByText('Short legs')).toBeVisible()
  expect(reads).toHaveLength(1)
})

for (const distribution of [true, false]) {
  test('individual map follows the selected card, published range=' + distribution, async ({ page }) => {
    const layers = (newest: boolean) => ({
      range: distribution ? range : undefined,
      discovery: newest ? point : null,
    })
    await openDex(page, false, layers)
    await page.locator('article button').first().click()
    for (const newest of [true, false]) {
      if (!newest) await page.getByRole('button', { name: 'Next card' }).click()
      await expect(page.getByText(newest ? 'Short legs' : 'Golden coat')).toBeVisible()
      await expect(page.locator('article')).not.toContainText('Collected 2 times')
      await expect(page.getByText(newest ? '1/2' : '2/2', { exact: true })).toBeVisible()
      await checkMap(page, layers(newest), 'Dec ' + (newest ? '16' : '15') + ', 2026')
    }
  })
}

test('Dex keeps a revoked cover unavailable without signing out or marking it read', async ({
  page,
}) => {
  const { latest, reads } = await openDex(page, true)
  const path = '**/cards/' + latest + '/illustration'
  await page.route(path, (route) => route.fulfill({ status: 403, json: { code: 'forbidden' } }))
  const response = page.waitForResponse(path)
  await page.getByRole('button', { name: /Paused species/ }).click()
  expect((await response).status()).toBe(403)
  await expect(page.locator('article img')).toHaveCount(0)
  await page.getByRole('button', { name: /View cards/ }).click()
  await expect(page.getByLabel('Email', { exact: true })).toBeEnabled()
  expect(reads).toEqual([])
})

test('share sends only the selected illustration PNG and cancel keeps the card', async ({ page }) => {
  const { older, latest, reads } = await openDex(page)
  const art = await sharp({ create: { width: 128, height: 128, channels: 3, background: '#ef2482' } })
    .png()
    .toBuffer()
  await page.route('**/cards/' + older + '/illustration', (r) =>
    r.fulfill({ contentType: 'image/png', body: art }),
  )
  await page.locator('article button').first().click()
  await expect.poll(() => reads).toEqual([latest])
  await page.getByRole('button', { name: 'Next card' }).click()
  await page.getByText('View original photo').click()
  await expect(page.getByRole('dialog').locator('img')).toHaveJSProperty('naturalWidth', 70)
  await page.getByRole('button', { name: 'CLOSE', exact: true }).click()
  await page.evaluate(() => {
    navigator.canShare = () => true
    navigator.share = async (data) => {
      const file = data!.files![0]!
      const image = await createImageBitmap(file)
      const sample = document.createElement('canvas').getContext('2d')!
      sample.drawImage(image, 400, 750, 1, 1, 0, 0, 1, 1)
      document.body.dataset.sent = JSON.stringify([
        Object.keys(data!),
        data!.files!.length,
        file.name,
        file.type,
        image.width,
        image.height,
        ...sample.getImageData(0, 0, 1, 1).data,
      ])
      throw new DOMException('Cancelled', 'AbortError')
    }
  })
  await whileHeld(async (release) => {
    await page.route('**/homepage.png', async (route) => {
      await release
      await route.continue()
    })
    await page.getByRole('button', { name: 'SHARE' }).click()
    await expect(page.getByRole('status').filter({ hasText: 'Preparing your card…' })).toBeVisible()
    await expect(page.getByRole('dialog').locator('button, img')).toHaveCount(0)
  })
  await expect(page.locator('body')).toHaveAttribute(
    'data-sent',
    JSON.stringify([['files'], 1, 'DarwinDex.png', 'image/png', 1200, 1600, 239, 36, 130, 255]),
  )
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByText('Golden coat')).toBeVisible()
  expect(reads).toEqual([latest, older])
})

test('poster generation retries and unsupported sharing downloads all five tiers', async ({ page }) => {
  const tiers = ['common', 'uncommon', 'rare', 'epic', 'legendary'] as const
  let rarity: Card['rarity'] = 'common'
  await openDex(page, false, () => ({ rarity }))
  await page.locator('article button').first().click()
  await page.route('**/homepage.png', (r) => r.abort(), { times: 1 })
  for (const [index, tier] of tiers.entries()) {
    rarity = tier
    if (index) await page.getByRole('button', { name: 'Next card' }).click()
    await page.getByRole('button', { name: 'SHARE' }).click()
    if (!index) await page.getByRole('button', { name: 'TRY AGAIN' }).click()
    const download = page.waitForEvent('download')
    await page.getByText('SAVE IMAGE').click()
    const image = sharp(await (await download).path())
    expect(await image.metadata()).toMatchObject({ format: 'png', width: 1200, height: 1600 })
    const gray = await image.resize(220).greyscale().raw().toBuffer()
    const stars = gray.subarray(12 * 220 + 54, 12 * 220 + 166)
    expect(stars.filter((v, i) => v > 120 && (stars[i - 1] ?? 0) <= 120)).toHaveLength(index + 1)
    const pixel = (x: number, y: number) => gray[y * 220 + x]!
    for (let x = 3; x <= 216; x++) {
      if (pixel(x, 3) < 110 || pixel(x, 289) < 110) throw new Error('Open horizontal frame at ' + x)
    }
    for (let y = 3; y <= 289; y++) {
      if (pixel(3, y) < 110 || pixel(216, y) < 110) throw new Error('Open vertical frame at ' + y)
    }
  }
  await expect(page.getByText('Short legs')).toBeVisible()
})

test('opening a card keeps navigation in place while the illustration loads', async ({ page }) => {
  const { latest, reads } = await openDex(page)
  const tile = page.locator('article button').first()
  await expect(tile.locator('img')).toBeVisible()
  const share = page.getByRole('button', { name: 'SHARE' })
  const loading = page.getByRole('status').filter({ hasText: 'Loading card…' })
  const position = await whileHeld(async (release) => {
    await page.route('**/cards/' + latest + '/illustration', async (route) => {
      await release
      await route.fallback()
    })
    await tile.click()
    await expect(loading).toBeVisible()
    await expect(loading.locator('svg').first()).toBeVisible()
    await expect(share).toBeDisabled()
    expect(reads).toEqual([])
    return share.boundingBox()
  })
  await expect(share).toBeEnabled()
  await expect(loading).toHaveCount(0)
  expect(await share.boundingBox()).toEqual(position)
})

// The H5 menu is gone. Verify the confirmation boundary with the signed-in browser's
// API session and two disposable holdings, independently of the no-menu UI check.
test('deleting the selected card needs a separate confirmation for each holding', async ({ page }) => {
  const { localSql } = await import('../../fixtures/services')
  const { collectedCard } = await import('../../fixtures/collection')
  const { playerCode } = await import('../../helpers/mail')
  const email = randomUUID() + '@example.test'
  localSql("insert into public.player_admissions(email) values (:'email')", { email })
  await page.goto('/')
  await page.getByLabel('Email', { exact: true }).fill(email)
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: 'Email me a code' }).click()
  const digit = page.getByLabel('Digit 1 of 6')
  await expect(digit).toBeVisible()
  await digit.fill(await playerCode(email))
  await expect(page.getByRole('button', { name: 'DEX', exact: true })).toBeVisible()
  const api = process.env.NEXT_PUBLIC_API_URL + '/v1/player/'
  const session = await page.request.get(api + 'session')
  expect(session.status()).toBe(200)
  const owner = { id: (await session.json()).player.id, instanceId: randomUUID() }
  const first = collectedCard(owner)
  const second = collectedCard(owner)
  for (const [id, copies, remaining] of [
    [first, 2, second],
    [second, 1, null],
  ] as const) {
    const url = api + 'cards/' + id + '?copies=' + copies + '&requestId=' + randomUUID()
    const headers = { 'x-player-id': owner.id }
    expect((await page.request.delete(url, { headers })).status()).toBe(400)
    const confirmed = await page.request.delete(url + '&confirm=delete', { headers })
    expect(confirmed.status()).toBe(200)
    expect(await confirmed.json()).toMatchObject({ remaining })
  }
})

test('my card keeps sharing without a card actions menu', async ({ page }) => {
  await openDex(page)
  await page.locator('article button').first().click()
  await expect(page.getByRole('button', { name: 'SHARE' })).toBeEnabled()
  await expect(page.locator('header button')).toHaveCount(0)
  await expect(page.getByRole('button', { name: /Card actions|Delete card|Feedback/ })).toHaveCount(0)
})

test('a deletion in another window closes only the matching private card', async ({ page, context }) => {
  const { player, latest, older } = await openDex(page)
  await page.locator('article button').first().click()
  await page.getByRole('button', { name: 'PIXEL ART' }).click()
  const other = await context.newPage()
  await other.goto('/')
  const deleted = (id: string) =>
    other.evaluate(
      ({ playerId, id }) => {
        const channel = new BroadcastChannel('scan.' + playerId)
        channel.postMessage({ deleted: id })
        channel.close()
      },
      { playerId: player.id, id },
    )
  await deleted(older)
  await expect(page.getByRole('dialog')).toBeVisible()
  await deleted(latest)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByText('Short legs')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'SHARE' })).toHaveCount(0)
})

test.describe('inline map touch gestures', () => {
  test.use({ hasTouch: true })

  test('pinching and dragging keeps the same individual until a tap restores the map', async ({
    page,
  }) => {
    await openDex(page, false, () => ({ range, discovery: point }))
    await page.locator('article button').first().click()
    const open = page.getByRole('button', { name: 'Enlarge map' })
    await open.tap()
    const reset = page.getByRole('button', { name: 'Reset map' })
    const frame = (await reset.boundingBox())!
    const layer = page.locator('article svg[viewBox="-180 -90 360 180"]')
    const initial = (await layer.boundingBox())!
    const session = await page.context().newCDPSession(page)
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', xs: number[]) =>
      session.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: xs.map((x, id) => ({ x: frame.x + x, y: frame.y + 80, id })),
      })
    await touch('touchStart', [105, 205])
    await touch('touchMove', [55, 255])
    await touch('touchEnd', [])
    await expect
      .poll(async () => (await layer.boundingBox())!.width)
      .toBeGreaterThan(initial.width * 1.5)
    const zoomed = (await layer.boundingBox())!
    await touch('touchStart', [210])
    await touch('touchMove', [115])
    await touch('touchEnd', [])
    await expect.poll(async () => (await layer.boundingBox())!.x).toBeLessThan(zoomed.x - 70)
    await expect(page.getByText('Short legs')).toBeVisible()
    await reset.tap({ position: { x: 25, y: 25 } })
    await expect(open).toBeVisible()
    await expect(page.getByText('Short legs')).toBeVisible()
  })
})

test('failed Dex pagination retries the same cursor and keeps the current cards', async ({ page }) => {
  const { requests } = await openDex(page, false, undefined, true)
  await page.route('**/dex?*', (route) => route.fulfill({ status: 502, body: 'Bad Gateway' }), {
    times: 1,
  })
  await page.getByRole('button', { name: 'Load more' }).click()
  await expect(page.getByRole('main').getByRole('alert')).toHaveText('Could not load more species.')
  await expect(page.locator('article')).toHaveCount(2)
  await expect(page.getByRole('button', { name: 'Load more' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Retry' }).click()
  await expect.poll(() => requests.at(-1)?.get('after')).toBe('next')
  await expect(page.getByRole('main').getByRole('alert')).toHaveCount(0)
  await expect(page.locator('article')).toHaveCount(2)
})
