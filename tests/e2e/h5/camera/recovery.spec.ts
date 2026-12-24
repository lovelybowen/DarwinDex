import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'
import sharp from 'sharp'
import { mock, player, scannerState } from '../../../fixtures/camera'
import { camera } from '../../../helpers/camera'

test('waiting from the tap includes upload time and exits only at 60 seconds without starting over', mock, async ({
  page,
}) => {
  await page.clock.install()
  await camera(page, 'live')
  const id = randomUUID()
  let accepted = false
  let unknown = false
  const writes: string[] = []
  const receipt = {
    id,
    submissionId: randomUUID(),
    receivedAt: new Date().toISOString(),
    status: 'queued' as const,
    remaining: 0,
    charged: 1 as const,
  }
  await page.route('**/v1/player/scanner?*', (r) =>
    r.fulfill({
      json: scannerState({
        active: accepted ? receipt : null,
        dailyRemaining: accepted ? 0 : 1,
        restriction: accepted ? 'exhausted' : null,
        serverTime: receipt.receivedAt,
      }),
    }),
  )
  await page.route('**/v1/player/uploads', (r) =>
    r.fulfill({ json: { putUrl: 'http://127.0.0.1:3000/photo' } }),
  )
  let finishUpload!: () => void
  const put = new Promise<void>((resolve) => {
    finishUpload = resolve
  })
  await page.route('**/photo', async (r) => {
    await put
    await r.fulfill({ status: 200 })
  })
  await page.route('**/v1/player/observations', (r) => {
    accepted = true
    receipt.submissionId = r.request().postDataJSON().submissionId
    return r.fulfill({ json: receipt })
  })
  await page.route('**/' + id + '/photo?*', (r) => r.fulfill({ path: 'tests/fixtures/01D.png' }))
  await page.route('**/observations/' + id + '?*', (r) =>
    r.fulfill({ json: { id, stage: unknown ? 'unknown' : 'identifying', identification: null } }),
  )
  page.on('request', (r) => {
    if (['PUT', 'POST'].includes(r.method())) writes.push(r.method())
  })
  await page.goto('/')
  await page.evaluate(() =>
    document.addEventListener(
      'click',
      () => {
        document.documentElement.dataset.tappedAt = String(Date.now())
      },
      { once: true, capture: true },
    ),
  )
  const putSent = page.waitForRequest('**/photo')
  await page.getByRole('button', { name: 'SCAN', exact: true }).click()
  await putSent
  const dex = page.getByRole('button', { name: 'Dex', exact: true })
  await page.clock.fastForward(10000)
  await expect(page.getByText('Taking a closer look…')).toHaveCount(0)
  finishUpload()
  await expect(page.getByText('38%')).toBeVisible()
  const advanceTo = async (seconds: number) => {
    const elapsed = await page.evaluate(
      () => Date.now() - Number(document.documentElement.dataset.tappedAt),
    )
    await page.clock.fastForward(Math.max(1, seconds * 1000 - elapsed))
  }
  await advanceTo(15)
  await expect(page.getByText('Taking a closer look…')).toBeVisible()
  await advanceTo(30)
  await expect(page.getByText('Taking a little longer. Please wait.')).toBeVisible()
  unknown = true
  await advanceTo(59)
  await expect(dex).toHaveCount(0)
  await expect(page.getByText(/We’re checking the result/)).toBeVisible()
  await expect(page.getByText('38%')).toBeVisible()
  await advanceTo(60)
  await expect(dex).toBeVisible()
  await page.getByRole('button', { name: 'KEEP WAITING' }).click()
  await expect(dex).toHaveCount(0)
  await page.getByText('Wait options').click()
  await dex.click()
  await expect(page.locator('header')).toHaveText('MY DEX')
  await page.getByRole('button', { name: 'SCAN', exact: true }).click()
  await expect(dex).toBeVisible()
  await expect(page.getByText('38%')).toBeVisible()
  await expect(page.locator('video')).toHaveCount(0)
  await page.reload()
  await expect(dex).toBeVisible()
  await expect(page.getByText('38%')).toBeVisible()
  await page.getByRole('button', { name: 'Profile', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible()
  await page.getByRole('button', { name: 'SCAN', exact: true }).click()
  await expect(page.getByText('KEEP WAITING')).toBeVisible()
  expect(writes).toEqual(['POST', 'PUT', 'POST'])
})

for (const late of [false, true])
  test(
    late
      ? 'a delayed save with an automatic receipt keeps the current card open'
      : 'last scan becomes a pending card while away and keeps the original 29th minute deadline',
    mock,
    async ({ page, context }) => {
      await page.clock.install()
      await camera(page, 'live')
      const id = randomUUID()
      const cardId = randomUUID()
      const receivedAt = '2026-12-15T12:00:00Z'
      const receipt = {
        id,
        submissionId: randomUUID(),
        receivedAt,
        status: 'queued' as const,
        remaining: 0,
        charged: 1 as const,
      }
      const writes: string[] = []
      page.on('request', (r) => {
        if (r.method() !== 'GET' && r.method() !== 'OPTIONS') writes.push(r.url())
      })
      await page.route('**/v1/player/scanner?*', (r) =>
        r.fulfill({
          json: scannerState({
            active: receipt,
            dailyRemaining: 0,
            restriction: 'exhausted',
            serverTime: '2026-12-15T12:01:00Z',
          }),
        }),
      )
      await page.route('**/' + id + '/photo?*', (r) => r.fulfill({ path: 'tests/fixtures/01D.png' }))
      let ready = false
      const identification = {
        scientificName: 'Felis catus',
        commonName: { zh: '家猫', en: 'Domestic Cat' },
        traits: [{ zh: '白胸毛', en: 'White bib' }],
        guide: { zh: '白胸毛', en: 'White bib' },
      }
      await page.route('**/observations/' + id + '?*', (r) =>
        r.fulfill({
          json: ready
            ? { id, stage: 'identified', identification, cardId, drawing: 'ready' }
            : { id, stage: 'identifying', identification: null },
        }),
      )
      await page.route('**/' + id + '/card?*', (r) =>
        r.fulfill({
          json: {
            id: cardId,
            nickname: 'Scout',
            rarity: 'common',
            foundOn: '2026-12-15',
            createdAt: '2026-12-15T12:02:00Z',
            expiresAt: '2026-12-15T12:32:00Z',
            serverTime: '2026-12-15T12:31:05Z',
            stats: [58, 62, 44, 86, 65, 70],
            introduction: { zh: '家猫', en: 'Domestic Cat' },
            fact: { zh: '胡须', en: 'Whiskers' },
          },
        }),
      )
      await page.route('**/' + id + '/illustration?*', (r) =>
        r.fulfill({ body: art, contentType: 'image/png' }),
      )
      const art = await sharp('tests/fixtures/01D.png').resize(1024, 1024).png().toBuffer()
      await page.goto('/')
      await expect(page.getByText('38%')).toBeVisible()
      await context.setOffline(true)
      await expect(page.getByText(/Connection lost/)).toBeVisible()
      await expect(page.getByText('38%')).toBeVisible()
      await page.getByText('Dex', { exact: true }).click()
      ready = true
      await context.setOffline(false)
      await expect(page.locator('header')).toHaveText('MY DEX')
      await page.getByRole('button', { name: 'SCAN', exact: true }).click()
      await expect(page.getByText('100%')).toBeVisible()
      await expect(page.getByText(/Auto-save to Dex in 00:5[0-5]/)).toBeVisible()
      await expect(page.getByText('All scans used')).toHaveCount(0)
      await expect(page.getByText('DR. LIN', { exact: true })).toHaveCount(0)
      let checked = false
      const decision = {
        id: cardId,
        original: false,
        status: 'collected',
        currentCopies: 2,
        receipt: { copies: 1, firstXp: 50, method: 'automatic' },
      }
      if (late) {
        await page.clock.fastForward(52000)
        const post = page.waitForRequest('**/v1/player/cards/' + cardId + '/save')
        let reply!: () => void
        const committed = new Promise<void>((resolve) => {
          reply = resolve
        })
        await page.route('**/v1/player/cards/' + cardId + '/save', async (route) => {
          await committed
          await route.fulfill({ json: decision })
        })
        await page.getByRole('button', { name: 'SAVE TO DEX', exact: true }).click()
        await post
        await page.clock.fastForward(4000)
        reply()
      } else {
        await page.route('**/v1/player/cards/' + cardId + '?*', (r) => {
          checked = true
          return r.fulfill({ json: decision })
        })
        await page.getByText('View original photo').click()
        const viewer = page.getByRole('dialog')
        await expect(viewer.getByRole('img')).toBeVisible()
        await page.clock.fastForward(56000)
        await expect.poll(() => checked).toBe(true)
        await expect(viewer.getByRole('img')).toBeVisible()
        await viewer.getByRole('button', { name: 'CLOSE', exact: true }).click()
      }
      await expect(page.getByText('2 CARDS')).toBeVisible()
      await expect(page.getByText('MY CARD')).toBeVisible()
      await expect(page.getByText('SAVE TO DEX')).toHaveCount(0)
      await expect(page.getByText('SHARE')).toBeEnabled()
      await expect(page.getByText('NEW SPECIES!')).toHaveCount(0)
      expect(writes).toHaveLength(late ? 1 : 0)
    },
  )

test('unconfirmed receipt stays pending while away and is looked up before any retry', mock, async ({
  page,
}) => {
  await page.clock.install()
  await camera(page, 'live')
  await page.addInitScript(() => {
    const setItem = Storage.prototype.setItem
    Storage.prototype.setItem = function (key, value) {
      if (this === localStorage) throw new DOMException('Full', 'QuotaExceededError')
      return setItem.call(this, key, value)
    }
  })
  let attempts = 0
  let checks = 0
  let submissionId = ''
  const id = randomUUID()
  await page.route('**/v1/player/uploads', (r) =>
    r.fulfill({ json: { putUrl: 'http://127.0.0.1:3000/photo' } }),
  )
  await page.route('**/photo', (r) => r.fulfill({ status: 200 }))
  await page.route('**/v1/player/observations', (r) => {
    attempts++
    submissionId = r.request().postDataJSON().submissionId
    return r.abort()
  })
  let recovered = false
  const receipt = () => ({
    id,
    submissionId,
    status: 'queued' as const,
    remaining: 4,
    charged: 1 as const,
    receivedAt: new Date().toISOString(),
  })
  await page.route('**/v1/player/submissions/*', (r) => {
    checks++
    expect(r.request().url()).toContain(submissionId)
    return recovered ? r.fulfill({ json: receipt() }) : r.abort()
  })
  await page.route('**/' + id + '/photo?*', (r) => r.fulfill({ path: 'tests/fixtures/01D.png' }))
  await page.route('**/observations/' + id + '?*', (r) =>
    r.fulfill({ json: { id, stage: 'identifying', identification: null } }),
  )
  await page.goto('/')
  await page.getByRole('button', { name: 'SCAN', exact: true }).click()
  await expect(page.getByText(/Connection lost/)).toBeVisible()
  await page.clock.fastForward(30000)
  await expect.poll(() => checks).toBeGreaterThan(0)
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide')))
  await expect(page.getByRole('img', { name: 'Frozen photo' })).toHaveCount(0)
  const resumed: string[] = []
  page.on('request', (request) => {
    const { pathname } = new URL(request.url())
    if (request.method() !== 'OPTIONS' && pathname.startsWith('/v1/player/')) resumed.push(pathname)
  })
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow')))
  await expect(page.getByText(/Connection lost/)).toBeVisible()
  expect(resumed.slice(0, 2)).toEqual(['/v1/player/session', '/v1/player/submissions/' + submissionId])
  await page.reload()
  await expect(page.getByText(/Connection lost/)).toBeVisible()
  await page.clock.fastForward(30500)
  await expect(page.getByText(/Receipt not confirmed/)).toBeVisible()
  await page.setViewportSize({ width: 640, height: 320 })
  await page.addStyleTag({ content: 'html{font-size:125%}' })
  for (const name of ['KEEP WAITING', 'Dex', 'Profile'])
    await expect(page.getByRole('button', { name, exact: true })).toBeInViewport({ ratio: 1 })
  await page.getByText('Profile', { exact: true }).click()
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible()
  recovered = true
  await page.route('**/v1/player/scanner?*', (r) =>
    r.fulfill({ json: scannerState({ active: receipt(), dailyRemaining: 4 }) }),
  )
  await page.getByRole('button', { name: 'SCAN', exact: true }).click()
  await expect(page.getByText('38%')).toBeVisible()
  await expect(page.getByText('KEEP WAITING')).toBeVisible()
  await expect(page.getByText(/Receipt not confirmed/)).toHaveCount(0)
  expect(checks).toBeGreaterThan(0)
  expect(attempts).toBe(1)
  expect(resumed).not.toContain('/v1/player/uploads')
})

test('signing back in on the same browser restores the long wait without replaying a closed guide', mock, async ({
  page,
}) => {
  await camera(page, 'live')
  const id = randomUUID()
  const submissionId = randomUUID()
  const instances = new Set<string>()
  let signedIn = true
  await page.route('**/v1/player/session', (r) => {
    if (r.request().method() === 'DELETE') {
      signedIn = false
      return r.fulfill({ status: 204 })
    }
    return signedIn
      ? r.fulfill({ json: { player, sessionTag: 'test' } })
      : r.fulfill({ status: 401, json: { code: 'unauthorized' } })
  })
  await page.route('**/auth/challenges', (r) =>
    r.fulfill({ json: { challengeId: 'test', resendAfter: 60, expiresIn: 600 } }),
  )
  await page.route('**/auth/sessions', (r) => {
    signedIn = true
    return r.fulfill({ json: { player } })
  })
  await page.route('**/v1/player/scanner?*', (r) => {
    instances.add(new URL(r.request().url()).searchParams.get('instanceId')!)
    return r.fulfill({
      json: scannerState({
        active: {
          id,
          submissionId,
          status: 'queued',
          charged: 1,
          remaining: 4,
          receivedAt: '2026-12-14T12:00:00Z',
        },
        serverTime: '2026-12-14T12:01:30Z',
        dailyRemaining: 4,
      }),
    })
  })
  await page.route('**/' + id + '/photo?*', (r) => r.fulfill({ path: 'tests/fixtures/01D.png' }))
  await page.route('**/observations/' + id + '?*', (r) =>
    r.fulfill({
      json: {
        id,
        stage: 'identified',
        identification: {
          scientificName: 'Felis catus',
          commonName: { zh: '家猫', en: 'Domestic Cat' },
          traits: [{ zh: '白胸毛', en: 'White bib' }],
          guide: { zh: '白胸毛', en: 'White bib' },
        },
      },
    }),
  )
  await page.goto('/')
  // The first guide arrives after the timed options. It stays mounted while
  // the player checks the exits, and a closed guide never starts over.
  await expect(page.getByText('Felis catus')).toBeVisible()
  await page.getByText('Show all').click()
  await page.getByText('Wait options').click()
  await page.getByText('KEEP WAITING').click()
  await expect(page.getByText('Felis catus')).toBeVisible()
  await page.getByText('Close', { exact: true }).click()
  await expect(page.getByText('83%')).toBeVisible()
  await page.getByText('Wait options').click()
  await page.getByText('Profile', { exact: true }).click()
  await page.getByRole('button', { name: 'Sign out' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Sign out' }).click()
  await page.getByLabel('Email', { exact: true }).fill(player.email)
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: 'Email me a code' }).click()
  await page.getByLabel('Digit 1 of 6').fill('123456')
  await expect(page.getByText('83%')).toBeVisible()
  await page.getByText('KEEP WAITING').click()
  await expect(page.getByText('ASK DR. LIN')).toBeVisible()
  await expect(page.getByText('DR. LIN', { exact: true })).toHaveCount(0)
  expect([...instances]).toEqual([expect.stringMatching(/^[a-f0-9-]{36}$/)])
})

test('disconnect during PUT keeps the frozen frame and reconnect checks the slot without another upload', mock, async ({
  page,
  context,
}) => {
  await page.clock.install()
  await camera(page, 'live')
  let writes = 0
  let uploads = 0
  let offline = false
  await page.route('**/v1/player/scanner?*', (r) =>
    offline ? r.abort() : r.fulfill({ json: scannerState({}) }),
  )
  await page.route('**/v1/player/uploads', (r) =>
    r.fulfill({ json: { putUrl: 'http://127.0.0.1:3000/photo' } }),
  )
  await page.route('**/photo', async (r) => {
    uploads++
    offline = true
    await context.setOffline(true)
    await r.abort()
  })
  page.on('request', (r) => {
    if (r.url().endsWith('/observations')) writes++
  })
  await page.goto('/')
  await page.getByRole('button', { name: 'SCAN', exact: true }).click()
  await expect(page.getByText(/Connection lost/)).toBeVisible()
  await expect(page.getByRole('img', { name: 'Frozen photo' })).toBeVisible()
  await page.clock.fastForward(61000)
  await expect(page.getByText('12%')).toBeVisible()
  await page.getByText('Dex', { exact: true }).click()
  await page.getByRole('button', { name: 'SCAN', exact: true }).click()
  await expect(page.getByRole('button', { name: 'TRY AGAIN' })).toBeVisible()
  offline = false
  await context.setOffline(false)
  await expect(page.locator('video')).toBeVisible()
  expect(uploads).toBe(1)
  expect(writes).toBe(0)
})

test('scanner recovery allows one check and never resubmits a photo', mock, async ({ page }) => {
  await camera(page, 'live')
  let checks = 0
  let writes = 0
  let release!: () => void
  const held = new Promise<void>((resolve) => {
    release = resolve
  })
  page.on('request', (request) => {
    if (request.method() === 'POST') writes++
  })
  await page.route('**/v1/player/scanner?*', async (route) => {
    if (++checks === 1) return route.fulfill({ status: 503, json: { code: 'unavailable' } })
    await held
    await route.fulfill({ json: scannerState({}) })
  })
  await page.goto('/')
  await page.getByRole('button', { name: 'TRY AGAIN' }).click()
  try {
    await expect(page.getByRole('button', { name: 'CONNECTING…' })).toBeDisabled()
    await page.evaluate(() => window.dispatchEvent(new Event('online')))
    await expect.poll(() => checks).toBe(2)
  } finally {
    release()
  }
  await expect(page.locator('video')).toBeVisible()
  expect(checks).toBe(2)
  expect(writes).toBe(0)
})
