import { expect, test, type Page, type Route } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import type { components } from '@darwindex/contracts/player'
import { balance, defaultProfile, summary } from '../../fixtures/growth'

async function profile(page: Page, rareCount = 1) {
  const player = {
    id: randomUUID(),
    nickname: 'Scout',
    email: 'sam@example.test',
    avatar: 'fox',
    timeZone: 'UTC',
  }
  const speciesId = randomUUID()
  const commonName = { en: 'Domestic Cat', zh: '家猫' }
  const rare = Array.from({ length: rareCount }, () => ({
    id: randomUUID(),
    speciesId,
    commonName,
    rarity: 'epic',
    collectedOn: '2026-12-11',
  }))
  let info = defaultProfile
  const requests: object[] = []
  const opened: string[] = []
  const reads: string[] = []
  const session = { player, sessionTag: randomUUID() }
  await page.route('**/v1/player/scan-balance', (r) => r.fulfill({ json: balance }))
  await page.route('**/v1/player/session', (r) => r.fulfill({ json: session }))
  await page.route('**/v1/player/scanner?*', (r) =>
    r.fulfill({ json: { allowance: 5, remaining: 4, restriction: null, active: null } }),
  )
  await page.route('**/v1/player/growth', (r) => r.fulfill({ json: { ...summary, rare: rareCount } }))
  await page.route('**/v1/player/profile*', (r) => {
    const url = new URL(r.request().url())
    expect(r.request().headers()['x-player-id']).toBe(player.id)
    if (r.request().method() === 'PATCH') {
      const body = r.request().postDataJSON()
      requests.push(body)
      info = { ...info, ...body }
    }
    const cards = url.searchParams.has('section') ? rare : []
    return r.fulfill({ json: { ...info, total: cards.length, cards } })
  })
  await page.route('**/cards/*/illustration', (r) => r.fulfill({ path: 'tests/fixtures/01D.png' }))
  await page.route('**/cards/*/read', (r) => {
    reads.push(new URL(r.request().url()).pathname.split('/').at(-2)!)
    return r.fulfill({ json: { unread: reads.length < rareCount } })
  })
  await page.route('**/dex/' + speciesId + '/cards*', (r) => {
    const query = new URL(r.request().url()).searchParams.get('cardId')!
    const index = rare.findIndex((card) => card.id === query)
    opened.push(query)
    return r.fulfill({
      json: {
        id: query,
        nickname: info.nickname,
        foundOn: '2026-12-11',
        rarity: 'epic',
        introduction: commonName,
        fact: commonName,
        stats: [58, 62, 44, 86, 65, 70],
        identification: {
          scientificName: 'Felis catus',
          commonName,
          traits: [{ zh: '白胸毛', en: 'White bib' }],
          guide: commonName,
        },
        position: index + 1,
        copies: rare.length,
        previous: rare[index - 1]?.id ?? null,
        next: rare[index + 1]?.id ?? null,
      } satisfies components['schemas']['DexCard'],
    })
  })
  await page.goto('/')
  await page.getByRole('button', { name: /^(PROFILE|个人资料)$/ }).click()
  await expect(page.getByText(player.email)).toBeVisible()
  return { id: rare[0]?.id, requests, opened, reads, rare, session }
}

test('profile rare opens the selected older card and returns to its list', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 884 })
  const { rare, opened, reads } = await profile(page, 20)
  await page.getByRole('button', { name: /20 Rare/ }).click()
  const cards = page.getByRole('button', { name: /Domestic Cat.*EPIC.*Open card/ })
  await expect(cards).toHaveCount(20)
  const expected = rare.slice(14, 16).map((card) => card.id)
  const target = cards.nth(14)
  await target.evaluate((button) => button.scrollIntoView({ block: 'start' }))
  await expect(target).toBeInViewport({ ratio: 1 })
  const top = (index: number) =>
    cards.nth(index).evaluate((button) => button.getBoundingClientRect().top)
  const before = await top(14)
  await target.click()
  await expect(page.getByText('15/20', { exact: true })).toBeVisible()
  await expect(page.getByText('EPIC', { exact: true })).toBeVisible()
  expect(opened).toEqual(expected.slice(0, 1))
  await expect.poll(() => reads).toEqual(expected.slice(0, 1))
  await expect(page.getByRole('button', { name: 'DEX', exact: true })).toBeVisible()
  const back = page.getByRole('button', { name: 'Back to rare cards' })
  await back.click()
  expect(await top(14)).toBe(before)
  await expect(target).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(cards.nth(15)).toBeFocused()
  const nextTop = await top(15)
  await page.keyboard.press('Enter')
  await expect(page.getByText('16/20', { exact: true })).toBeVisible()
  expect(opened).toEqual(expected)
  await expect.poll(() => reads).toEqual(expected)
  await back.press('Enter')
  expect(await top(15)).toBe(nextTop)
  await expect(cards.nth(15)).toBeFocused()
  await page.getByRole('button', { name: 'BACK TO PROFILE' }).click()
  await expect(page.getByText('sam@example.test')).toBeVisible()
})

test('profile account preserves the draft on failure and offers official choices without a collection', async ({
  page,
}) => {
  const { requests } = await profile(page, 0)
  await page.getByRole('button', { name: /0 Rare/ }).click()
  await expect(page.getByText('No rare cards yet')).toBeVisible()
  await page.getByRole('button', { name: 'BACK TO PROFILE' }).click()
  await page.getByRole('button', { name: /Account/ }).click()
  await page.getByRole('button', { name: 'Edit nickname' }).click()
  const name = page.getByRole('textbox', { name: 'Nickname' })
  const save = page.getByRole('button', { name: 'SAVE NAME' })
  await name.fill('  ')
  await expect(save).toBeDisabled()
  await name.fill('  Sunny  ')
  await page.route('**/v1/player/profile', (r) => r.abort(), { times: 1 })
  await save.click()
  await expect(page.getByRole('dialog').getByRole('alert')).toBeVisible()
  await expect(name).toHaveValue('  Sunny  ')
  await save.click()
  await expect(page.getByRole('heading', { name: 'Sunny' })).toBeVisible()
  await page.getByRole('button', { name: 'Choose avatar' }).click()
  await expect(page.getByText(/Save a card to choose/)).toBeVisible()
  await expect(page.locator('input[type=file]')).toHaveCount(0)
  await page.getByRole('button', { name: 'Pixel rabbit' }).click()
  await page.getByRole('button', { name: 'SAVE AVATAR' }).click()
  await expect(page.locator('header')).toHaveText('ACCOUNT')
  await expect(page.getByRole('img', { name: 'Pixel rabbit' })).toBeVisible()
  expect(requests).toEqual([{ nickname: 'Sunny' }, { avatar: { official: 'rabbit' } }])
})

for (const english of [true, false])
  test(
    'profile edits cancel safely in a short viewport ' + (english ? 'en' : 'zh'),
    async ({ page, context }) => {
      if (!english)
        await context.addCookies([{ name: 'darwindex_language', value: 'zh', url: 'http://127.0.0.1' }])
      const { requests } = await profile(page)
      await page.evaluate(() => (document.documentElement.style.fontSize = '125%'))
      for (const [width, height] of [
        [320, 568],
        [640, 320],
        [320, 290],
      ] as const) {
        await page.setViewportSize({ width, height })
        const trigger = page.getByRole('button', { name: /Edit profile|编辑资料/ })
        await trigger.focus()
        await page.keyboard.press('Enter')
        const modal = page.getByRole('dialog')
        const input = modal.getByRole('textbox')
        await expect(input).toBeFocused()
        await input.fill('选中后取消')
        const cancel = modal.getByRole('button', { name: /Cancel|取消/ })
        await cancel.scrollIntoViewIfNeeded()
        await expect(cancel).toBeInViewport({ ratio: 1 })
        await cancel.click()
        await expect(trigger).toBeFocused()
        await expect(page.getByRole('heading', { name: 'Scout' })).toBeVisible()
      }
      expect(requests).toEqual([])
    },
  )

test('profile never offers the previous session name or a default avatar as current while retrying', async ({
  page,
}) => {
  const { requests } = await profile(page)
  await page.getByRole('button', { name: /Edit profile/ }).click()
  await page.getByRole('textbox', { name: 'Nickname' }).fill('Willow')
  await page.getByRole('button', { name: 'SAVE NAME' }).click()
  await expect(page.getByRole('heading', { name: 'Willow' })).toBeVisible()
  // The save also refreshes the profile. Keep the outage active until the user retries.
  const offline = (route: Route) => route.abort()
  await page.route('**/v1/player/profile', offline)
  await page.reload()
  await expect(page).toHaveURL('/profile')
  const retry = page.getByText('Retry profile')
  await expect(retry).toBeVisible()
  await expect(page.getByText('Scout')).toHaveCount(0)
  await expect(page.getByRole('button', { name: /Edit profile|Choose avatar/ })).toHaveCount(0)
  await expect(page.getByRole('img', { name: 'Pixel fox' })).toHaveCount(0)
  await page.unroute('**/v1/player/profile', offline)
  await retry.click()
  await page.getByRole('button', { name: /Edit profile/ }).click()
  await expect(page.getByRole('textbox', { name: 'Nickname' })).toHaveValue('Willow')
  expect(requests).toEqual([{ nickname: 'Willow' }])
})

for (const english of [true, false])
  test(
    'profile shows avatar failure beside the controls and keeps the selected animal ' +
      (english ? 'en' : 'zh'),
    async ({ page, context }) => {
      if (!english)
        await context.addCookies([{ name: 'darwindex_language', value: 'zh', url: 'http://127.0.0.1' }])
      await profile(page)
      await page.evaluate(() => (document.documentElement.style.fontSize = '125%'))
      for (const [width, height] of [
        [320, 568],
        [640, 320],
      ] as const) {
        await page.setViewportSize({ width, height })
        await page.getByRole('button', { name: /Choose avatar|选择头像/ }).click()
        const save = page.getByRole('button', { name: /SAVE AVATAR|保存头像/ })
        await expect(save).toBeDisabled()
        await expect(page.getByText(/Choose an avatar to save|先选择一个头像再保存/)).toBeVisible()
        const animal = page.getByRole('button', { name: /Pixel rabbit|像素兔子/ })
        await animal.click()
        await page.route('**/v1/player/profile', (r) => r.abort(), { times: 1 })
        await save.click()
        await expect(page.locator('footer [role=alert]')).toBeInViewport({ ratio: 1 })
        await expect(animal).toHaveAttribute('aria-pressed', 'true')
        await expect(save).toBeEnabled()
        await expect(save).toBeInViewport({ ratio: 1 })
        await page.getByRole('button', { name: /Cancel|取消/ }).click()
      }
    },
  )

test('profile releases rare thumbnails and rechecks avatar candidates on access denial', async ({
  page,
}) => {
  const { id } = await profile(page)
  await page.getByRole('button', { name: /1 Rare/ }).click()
  const thumb = page.getByRole('button', { name: /Open card/ }).locator('img')
  await expect(thumb).toBeVisible()
  const src = await thumb.evaluate((img: HTMLImageElement) => img.src)
  const readable = () =>
    page.evaluate(
      (url) =>
        fetch(url).then(
          (r) => r.ok,
          () => false,
        ),
      src,
    )
  expect(await readable()).toBe(true)
  await page.getByRole('button', { name: 'BACK TO PROFILE' }).click()
  await expect.poll(readable).toBe(false)
  await page.route('**/cards/' + id + '/illustration', (route) =>
    route.fulfill({ status: 401, json: { code: 'unauthorized' } }),
  )
  await page.getByRole('button', { name: 'Choose avatar' }).click()
  await expect(page.getByLabel('Email', { exact: true })).toBeEnabled()
})

test('a late rare thumbnail denial cannot sign out the next player', async ({ page }) => {
  const { id } = await profile(page)
  const path = '**/cards/' + id + '/illustration'
  let hold!: (route: Route) => void
  const held = new Promise<Route>((resolve) => {
    hold = resolve
  })
  await page.route(path, hold)
  await page.getByRole('button', { name: /1 Rare/ }).click()
  const pending = await held
  const player = { id: randomUUID(), nickname: 'Robin', email: 'robin@example.test', timeZone: 'UTC' }
  await page.route('**/v1/player/session', (route) => route.fulfill({ json: { player } }))
  const avatar = { version: randomUUID(), cardId: null }
  await page.route('**/v1/player/profile/avatar/' + avatar.version, (route) => {
    expect(route.request().headers()['x-player-id']).toBe(player.id)
    return route.fulfill({ path: 'tests/fixtures/01D.png' })
  })
  await page.route('**/v1/player/profile*', (route) =>
    route.fulfill({ json: { ...defaultProfile, nickname: player.nickname, avatar } }),
  )
  await page.evaluate(() => new BroadcastChannel('player-session').postMessage('changed'))
  await page.getByRole('button', { name: 'PROFILE', exact: true }).click()
  await expect(page.getByText(player.email)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Choose avatar' }).locator('img')).toBeVisible()
  await pending.fulfill({ status: 403, json: { code: 'forbidden' } })
  await page.getByRole('button', { name: 'Choose avatar' }).click()
  await expect(page.getByRole('button', { name: 'Pixel rabbit' })).toBeVisible()
})

test('nickname stays open while saving and accepts Escape after a failure', async ({ page }) => {
  await profile(page)
  const edit = page.getByRole('button', { name: /Edit profile/ })
  await edit.click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill('Willow')
  let hold!: (route: Route) => void
  const held = new Promise<Route>((resolve) => {
    hold = resolve
  })
  await page.route('**/v1/player/profile', hold, { times: 1 })
  await dialog.getByRole('button', { name: 'SAVE NAME' }).click()
  const pending = await held
  await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeDisabled()
  await page.keyboard.press('Escape')
  await expect(dialog).toBeVisible()
  await pending.abort()
  await expect(dialog.getByRole('alert')).toBeVisible()
  await expect(dialog.getByRole('textbox')).toHaveValue('Willow')
  await page.keyboard.press('Escape')
  await expect(edit).toBeFocused()
  await edit.click()
  await expect(dialog.getByRole('textbox')).toHaveValue('Scout')
})

test('open profile lists release deleted cards and invalidate a pending avatar selection', async ({
  page,
}) => {
  await page.clock.install()
  const { rare, requests } = await profile(page, 3)
  await page.route('**/profile?section=rare*', (route) => {
    const after = new URL(route.request().url()).searchParams.get('after')
    const cards = after ? rare.slice(1) : rare.slice(0, 1)
    return route.fulfill({
      json: { ...defaultProfile, cards, total: rare.length, next: after ? null : rare[0]?.id },
    })
  })
  await page.getByRole('button', { name: /3 Rare/ }).click()
  const cards = page.getByRole('button', { name: /Open card/ })
  await page.getByRole('button', { name: 'Load more' }).click()
  await expect(cards).toHaveCount(3)
  rare.pop()
  await page.clock.fastForward(61000)
  await expect(cards).toHaveCount(2)
  await page.getByRole('button', { name: 'BACK TO PROFILE' }).click()
  await page.getByRole('button', { name: 'Choose avatar' }).click()
  const save = page.getByRole('button', { name: 'SAVE AVATAR' })
  await page
    .getByRole('button', { name: /Domestic Cat/ })
    .last()
    .click()
  await expect(save).toBeEnabled()
  rare.pop()
  await page.clock.fastForward(61000)
  await expect(page.getByRole('button', { name: /Domestic Cat/ })).toHaveCount(1)
  await expect(save).toBeDisabled()
  expect(requests).toEqual([])
})

test('profile feedback counts characters and submits only text without a card', async ({ page }) => {
  await profile(page)
  const posts: Record<string, unknown>[] = []
  await page.route('**/v1/player/feedback', (route) => {
    posts.push(route.request().postDataJSON())
    return route.fulfill({ json: { sent: true } })
  })
  await page.getByRole('button', { name: /^Feedback/ }).click()
  const message = page.getByRole('textbox')
  const send = page.getByRole('button', { name: 'SEND FEEDBACK' })
  await expect(send).toBeDisabled()
  await message.fill(' \n　')
  await expect(send).toBeDisabled()
  const text = '🌱'.repeat(500)
  await message.fill(text + '!')
  await expect(page.getByRole('dialog').getByRole('alert')).toHaveText('501/500')
  await expect(send).toBeDisabled()
  await message.fill(text)
  await send.click()
  await expect(page.getByText('Thank you!')).toBeVisible()
  expect(posts).toEqual([{ requestId: expect.any(String), message: text, attachments: [] }])
  await page.getByRole('button', { name: 'CLOSE' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

// Keep the reviewed card-feedback scenario. Its attachment flow now starts in
// Profile after viewing a card, and must never attach the last viewed card ID.
test('card feedback keeps chosen images through preview, replacement, removal and offline retry', async ({
  page,
}) => {
  await page.clock.install()
  await profile(page)
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const posts: Record<string, unknown>[] = []
  const ids: string[] = []
  await page.route('**/v1/player/feedback-attachments', (route) => {
    const image = route.request().postDataJSON()
    expect(Object.keys(image)).toEqual(['jpeg'])
    expect(image.jpeg).toMatch(/^\/9j/)
    const id = randomUUID()
    ids.push(id)
    return route.fulfill({ json: { id } })
  })
  await page.route('**/v1/player/feedback', (route) => {
    posts.push(route.request().postDataJSON())
    return posts.length === 1
      ? route.abort('internetdisconnected')
      : route.fulfill({ json: { sent: true } })
  })
  await page.getByRole('button', { name: /1 Rare/ }).click()
  await page.getByRole('button', { name: /Domestic Cat.*EPIC.*Open card/ }).click()
  await expect(page.getByText('White bib')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Card actions' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Back to rare cards' }).click()
  await page.getByRole('button', { name: 'BACK TO PROFILE' }).click()
  await page.getByRole('button', { name: /^Feedback/ }).click()
  const file = 'tests/fixtures/01D.png'
  const input = page.locator('input[type=file]')
  await input.setInputFiles(Array(6).fill(file))
  await expect(page.getByRole('dialog').getByRole('alert')).toBeVisible()
  await expect(page.getByText('Images · 0/5')).toBeVisible()
  const chooser = page.waitForEvent('filechooser')
  await button('Add images').click()
  await (await chooser).setFiles(Array(5).fill(file))
  await expect(page.getByText('Images · 5/5')).toBeVisible()
  await expect(button('Add images')).toHaveCount(0)
  await expect(button('SEND FEEDBACK')).toBeDisabled()
  await button('Image 1').click()
  const preview = page.getByAltText('Enlarged preview')
  await expect(preview).toBeVisible()
  const original = await preview.getAttribute('src')
  const replace = page.waitForEvent('filechooser')
  await button('Replace image').click()
  await (
    await replace
  ).setFiles({
    name: 'replacement.png',
    mimeType: 'image/png',
    buffer: Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
      'base64',
    ),
  })
  await expect(button('Image 1').locator('img')).not.toHaveAttribute('src', original!)
  await hideFeedback(page, true)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await hideFeedback(page, false)
  await expect(page.getByText('Images · 5/5')).toBeVisible()
  await button('Image 2').click()
  await button('REMOVE IMAGE').click()
  await expect(page.getByText('Images · 4/5')).toBeVisible()
  const message = 'The original photo takes a long time to open on my phone.'
  await page.getByRole('textbox').fill(message)
  await button('SEND FEEDBACK').click()
  await expect(button('TRY AGAIN')).toBeVisible()
  await page.clock.fastForward(11000)
  await expect(page.getByRole('textbox')).toHaveValue(message)
  await expect(page.getByText('Images · 4/5')).toBeVisible()
  await button('TRY AGAIN').click()
  await expect(page.getByText('Thank you!')).toBeVisible()
  await button('CLOSE').click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(ids).toHaveLength(4)
  expect(posts).toEqual([{ requestId: expect.any(String), message, attachments: ids }, posts[0]])
})

async function hideFeedback(page: Page, hidden: boolean) {
  await page.evaluate((value) => {
    Object.defineProperty(document, 'hidden', { configurable: true, value })
    document.dispatchEvent(new Event('visibilitychange'))
  }, hidden)
}

test('gallery and failed feedback survive a foreground check only for the same session', async ({
  page,
}) => {
  const { session } = await profile(page)
  await page.getByRole('button', { name: /^Feedback/ }).click()
  const message = page.getByRole('dialog').getByRole('textbox')
  await message.fill('keep this draft')
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Add images' }).click()
  const files = await chooser
  await hideFeedback(page, true)
  await expect(message).toHaveCount(0)
  await files.setFiles('tests/fixtures/01D.png')
  await hideFeedback(page, false)
  await expect(page.getByText('Images · 1/5')).toBeVisible()
  await page.route('**/v1/player/feedback-attachments', (route) => route.abort('internetdisconnected'))
  await page.getByRole('button', { name: 'SEND FEEDBACK' }).click()
  const retry = page.getByRole('button', { name: 'TRY AGAIN' })
  await expect(retry).toBeVisible()
  await hideFeedback(page, true)
  await expect(message).toHaveCount(0)
  await page.route('**/v1/player/session', (route) => route.abort('internetdisconnected'), { times: 1 })
  await hideFeedback(page, false)
  await expect(page.getByLabel('Email', { exact: true })).toBeEnabled()
  await expect(message).toHaveCount(0)
  await page.evaluate(() => window.dispatchEvent(new Event('online')))
  await expect(retry).toBeVisible()
  await expect(message).toHaveValue('keep this draft')
  await expect(page.getByText('Images · 1/5')).toBeVisible()
  await hideFeedback(page, true)
  session.sessionTag = randomUUID()
  await hideFeedback(page, false)
  await page.getByRole('button', { name: /^Feedback/ }).click()
  await expect(message).toHaveValue('')
  await expect(page.getByText('Images · 0/5')).toBeVisible()
})

test('a deleted card cannot reopen its draft after a gallery switch', async ({ page }) => {
  const { rare, opened } = await profile(page)
  const sources: string[] = []
  page.on('request', (request) => {
    if (request.url().endsWith('/feedback-source')) sources.push(request.url())
  })
  await page.getByRole('button', { name: /1 Rare/ }).click()
  await page.getByRole('button', { name: /Domestic Cat.*EPIC.*Open card/ }).click()
  await expect(page.getByText('White bib')).toBeVisible()
  const id = rare.pop()!.id
  await hideFeedback(page, true)
  await expect(page.getByText('White bib')).toHaveCount(0)
  await page.route('**/dex/*/cards*', (r) => r.fulfill({ status: 404, json: { code: 'not_found' } }))
  await hideFeedback(page, false)
  await expect(page.getByRole('button', { name: 'Back to rare cards' })).toBeVisible()
  await page.getByRole('button', { name: 'Back to rare cards' }).click()
  await page.getByRole('button', { name: 'BACK TO PROFILE' }).click()
  await page.getByRole('button', { name: /^Feedback/ }).click()
  await expect(page.getByRole('textbox')).toHaveValue('')
  await expect(page.getByRole('dialog')).not.toContainText('Domestic Cat')
  expect(opened).toEqual([id])
  expect(sources).toEqual([])
})

test('deletion keeps the verify target safe and requires a separate final click', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 884 })
  const { session } = await profile(page)
  const challengeId = randomUUID()
  const decisions: string[] = []
  let finish!: () => void
  const pending = new Promise<void>((resolve) => {
    finish = resolve
  })
  const confirmation = 'a'.repeat(64)
  await page.route('**/account/deletion-challenges', (r) =>
    r.fulfill({ json: { challengeId, resendAfter: 60 } }),
  )
  await page.route('**/account/deletion-verifications', (r) => {
    expect(r.request().headers()['x-player-id']).toBe(session.player.id)
    expect(r.request().postDataJSON()).toEqual({ challengeId, code: '408627' })
    return r.fulfill({ json: { confirmation, cleanupHours: 24, backupDays: 7 } })
  })
  await page.route('**/account/deletions', async (r) => {
    const body = r.request().postDataJSON()
    expect(body.confirmation).toBe(confirmation)
    decisions.push(body.decision)
    if (body.decision === 'delete') await pending
    await r.fulfill({ status: 204 })
  })
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await page.getByRole('button', { name: /^Account/ }).click()
  await button('Delete account').click()
  await expect(page.getByLabel('Email code')).toBeVisible()
  await hideFeedback(page, true)
  await expect(page.getByLabel('Email code')).toHaveCount(0)
  await hideFeedback(page, false)
  const verify = async () => {
    await page.getByLabel('Email code').fill('408627')
    const key = button('VERIFY CODE')
    const box = await key.boundingBox()
    await key.click()
    await expect(button('KEEP MY ACCOUNT')).toBeFocused()
    await expect(page.getByText(/online data within 24 hours/)).toBeVisible()
    const danger = await button('Delete account').boundingBox()
    expect(box!.y + box!.height).toBeLessThanOrEqual(danger!.y)
    return box!
  }
  const box = await verify()
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  await expect(page.locator('header')).toHaveText('ACCOUNT')
  expect(decisions).toEqual(['keep'])
  await page.setViewportSize({ width: 640, height: 320 })
  await button('Delete account').click()
  await verify()
  await hideFeedback(page, true)
  await expect(button('KEEP MY ACCOUNT')).toHaveCount(0)
  await hideFeedback(page, false)
  await expect(button('KEEP MY ACCOUNT')).toBeFocused()
  await button('Delete account').click()
  await expect(button('Delete account')).toBeDisabled()
  await expect(button('KEEP MY ACCOUNT')).toBeDisabled()
  await page.route('**/v1/player/session', (r) =>
    r.fulfill({ status: 401, json: { code: 'unauthorized' } }),
  )
  finish()
  await expect(page.locator('header')).toHaveText('Start exploring')
  expect(decisions).toEqual(['keep', 'delete'])
})
