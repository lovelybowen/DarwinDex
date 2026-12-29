import { openSpeciesMenu } from './species-menu'
import { expect, test } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { adminCode, playerCode } from '../../helpers/mail'

test.use({ baseURL: 'http://127.0.0.1:3048', viewport: { width: 1440, height: 960 } })
test('only preauthorized admins can sign in with player registration closed, revocation clears the open page', async ({
  page,
}) => {
  const { localSql } = await import('../../fixtures/services')
  const email = randomUUID() + '@example.test'
  localSql("insert into public.player_admissions(email) values (:'email')", { email })
  const player = process.env.NEXT_PUBLIC_API_URL + '/v1/player'
  const challenge = await page.request.post(player + '/auth/challenges', {
    data: { email, language: 'en', agreed: true },
  })
  expect(challenge.status()).toBe(200)
  const { challengeId } = await challenge.json()
  const login = await page.request.post(player + '/auth/sessions', {
    data: { email, challengeId, code: await playerCode(email), agreed: true },
  })
  expect(login.status()).toBe(200)
  const { player: profile } = await login.json()
  expect(profile.email).toBe(email)

  const changed = localSql(
    'update public.player_registration set enabled=false where enabled returning singleton',
  )
  try {
    await page.goto('/')
    const address = page.getByLabel('Email', { exact: true })
    await address.fill(email)
    await page.getByRole('button', { name: 'Send code' }).click()
    await expect(page.getByRole('main').getByRole('alert')).toContainText('not authorized')
    await expect(page.getByLabel('Email code')).toHaveCount(0)
    localSql("insert into public.admin_grants(email) values (:'email')", { email })
    await page.getByRole('button', { name: 'Send code' }).click()
    const digits = page.getByLabel('Email code')
    await expect(digits).toBeFocused()
    await expect(digits).toHaveAttribute('type', 'text')
    let attempts = 0
    page.on('request', (request) => {
      if (request.method() === 'POST' && request.url().endsWith('/v1/admin/auth/sessions')) attempts++
    })
    await digits.pressSequentially('012')
    await digits.press('Backspace')
    await expect(digits).toHaveValue('01')
    const code = await adminCode(email)
    const wrong = code === '123456' ? '654321' : '123456'
    await digits.evaluate((field, value) => {
      const clipboardData = new DataTransfer()
      clipboardData.setData('text', value.slice(0, 3) + ' ' + value.slice(3))
      field.dispatchEvent(
        new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }),
      )
    }, wrong)
    await expect(page.getByRole('main').getByRole('alert')).toContainText('Incorrect code')
    await expect(digits).toHaveValue(wrong)
    const cells = digits.locator('..').locator('span')
    await expect(cells).toHaveText([...wrong])
    await expect(cells.last()).toHaveCSS('outline-style', 'solid')

    for (const cell of await cells.all()) {
      const box = await cell.boundingBox()
      expect(box?.width).toBeGreaterThan(0)
      expect(box!.height).toBeCloseTo(box!.width, 0)
    }
    await expect(page.getByRole('button', { name: 'Send new code' })).toBeDisabled()
    await digits.press('Backspace')
    await expect(digits).toHaveValue('')
    await digits.pressSequentially(code.slice(0, 5))
    await expect(digits).toHaveValue(code.slice(0, 5))
    expect(attempts).toBe(1)
    await digits.press(code.slice(5))
    await expect(page.getByText(email)).toBeVisible()
    expect(attempts).toBe(2)
    await page.reload()
    await expect(page.getByText(email)).toBeVisible()
    localSql("delete from public.admin_grants where email=:'email'", { email })
    await expect(page.getByRole('heading', { name: 'Access no longer available' })).toBeVisible()
    await expect(page.getByText(email)).toHaveCount(0)
    const session = await page.request.get(player + '/session')
    expect(session.status()).toBe(200)
    expect((await session.json()).player).toEqual(profile)
    await page.getByRole('button', { name: 'Return to admin sign-in' }).click()
    await expect(address).toHaveValue('')
  } finally {
    if (changed === 't') localSql('update public.player_registration set enabled=true')
  }
})

test('admin language, change email and sign-out are available on a short screen', async ({ page }) => {
  const { localSql } = await import('../../fixtures/services')
  const email = randomUUID() + '@example.test'
  localSql("insert into public.admin_grants(email) values (:'email')", { email })
  await page.setViewportSize({ width: 800, height: 420 })
  await page.goto('/')
  await page.addStyleTag({ content: 'html{font-size:125%}' })
  const language = page.getByRole('button', { name: 'Language', exact: true })
  await page.setViewportSize({ width: 320, height: 568 })
  await language.click()
  await expect(page.getByRole('button', { name: '简体中文' })).toBeInViewport({ ratio: 1 })
  await expect(page.getByRole('button', { name: 'English' })).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('Escape')
  await expect(language).toBeFocused()
  await page.setViewportSize({ width: 800, height: 420 })
  await language.click()
  await page.getByRole('button', { name: '简体中文' }).click()
  await page.getByLabel('邮箱', { exact: true }).fill(email)
  await page.getByRole('button', { name: '发送验证码' }).click()
  const digits = page.getByLabel('邮箱验证码')
  await expect(digits).toBeVisible()
  const code = await adminCode(email, 'zh')
  await digits.fill(code.slice(0, 5))
  await page.getByRole('button', { name: '更换邮箱' }).click()
  await expect(digits).toHaveCount(0)
  await expect(page.getByLabel('邮箱', { exact: true })).toBeEditable()
  const next = randomUUID() + '@example.test'
  localSql("insert into public.admin_grants(email) values (:'email')", { email: next })
  await page.getByLabel('邮箱', { exact: true }).fill(next)
  await page.getByRole('button', { name: '发送验证码' }).click()
  await expect(digits).toHaveValue('')
  await digits.fill(await adminCode(next, 'zh'))
  await page
    .locator('header')
    .getByRole('button', { name: /@example.test/ })
    .click()
  await page.getByRole('button', { name: '退出登录' }).click()
  await expect(page.getByLabel('邮箱', { exact: true })).toHaveValue('')
  await page.reload()
  await expect(page.getByLabel('邮箱', { exact: true })).toHaveValue('')
  await page.getByRole('button', { name: '语言', exact: true }).click()
  await page.getByRole('button', { name: 'English', exact: true }).click()
  await expect(page.getByLabel('Email', { exact: true })).toHaveValue('')
  await page.reload()
  await expect(page.getByLabel('Email', { exact: true })).toHaveValue('')
  await expect(page.getByText(next)).toHaveCount(0)
})

test('a missing red fox keeps its name through manual source entry and reopens by synonym', async ({
  page,
}) => {
  const { localSql } = await import('../../fixtures/services')
  const email = randomUUID() + '@example.test'
  localSql("insert into public.admin_grants(email) values (:'email')", { email })
  try {
    const button = (name: string) => page.getByRole('button', { name, exact: true })
    await page.goto('/')
    await page.getByLabel('Email', { exact: true }).fill(email)
    await button('Send code').click()
    const digits = page.getByLabel('Email code')
    await expect(digits).toBeVisible()
    await digits.fill(await adminCode(email))
    await openSpeciesMenu(page)
    await button('New species').click()
    await button('Manual entry').click()
    await page.getByLabel('Scientific name or source ID').fill('gbif:invalid')
    await button('Find species').click()
    await expect(page.getByRole('heading', { name: 'Check the match' })).toBeVisible()
    await expect(button('Enter manually')).toHaveCount(0)
    await button('Back').click()
    await page.getByLabel('Scientific name or source ID').fill('Vulpes vulpes')
    await button('Find species').click()
    await button('Enter manually').click()
    await expect(button('Create and edit draft')).toBeDisabled()
    const name = page.getByLabel('Scientific name', { exact: true })
    await expect(name).toHaveValue('Vulpes vulpes')
    await page.getByLabel('Synonyms').fill('Canis vulpes')
    await page.getByLabel('Original URL').fill('https://www.gbif.org/species/900056')
    await page.getByLabel('External taxon ID').fill('900056')
    await page.getByLabel('Source version').fill('Fixture v2')
    await button('Back').click()
    await button('Back').click()
    await button('Find species').click()
    await button('Enter manually').click()
    await expect(page.getByLabel('Source version')).toHaveValue('Fixture v2')
    await page.getByLabel('Retrieved').fill('2026-12-19')
    await page.getByLabel('License').fill('CC BY 4.0')
    await page.getByLabel('Attribution').fill('Fixture credit')
    await page.getByLabel('Processing').fill('Name verified')
    await button('Create and edit draft').click()
    await expect(page).toHaveURL(/\/species\/catalog\/[^/]+\/edit\?name=/)
    await expect(page.getByLabel('Introduction')).toBeEditable()
    await expect(button('Save draft')).toBeDisabled()
    const identity = page.getByRole('definition').filter({ hasText: 'Vulpes vulpes' })
    await page.getByText('Basic information', { exact: true }).click()
    await expect(identity).toBeVisible()
    await expect(page.getByLabel('Current tier')).toBeVisible()
    await expect(page.getByRole('spinbutton')).toHaveCount(6)
    await page.getByText('Basic information', { exact: true }).click()
    await expect(identity).toBeHidden()
    await expect(page.getByText('Fixture credit').filter({ visible: true })).toHaveCount(0)
    await page.reload()
    await openSpeciesMenu(page)
    await page.getByLabel('Search catalog').fill('Canis vulpes')
    const row = page.getByRole('row').filter({ hasText: 'Vulpes vulpes' })
    await expect(row.getByText('Synonym', { exact: true })).toBeVisible()
    await row.getByRole('button', { name: /Vulpes vulpes/ }).click()
    await expect(page).toHaveURL(/\/species\/catalog\/[^/]+\/edit\?/)
    const detail = new URL(page.url())
    await button('Back to list').click()
    await expect(page.getByLabel('Search catalog')).toHaveValue('Canis vulpes')
    await button('Reset filters').click()
    await expect(page.getByLabel('Search catalog')).toHaveValue('')
    await page.getByLabel('Search catalog').fill('Canis vulpes')
    await row.getByRole('button', { name: 'Edit', exact: true }).click()
    await expect(page).toHaveURL(detail.href)
    const introduction = page.getByLabel('Introduction')
    await expect(introduction).toBeEditable()
    await expect(button('Previous')).toHaveCount(0)
    await expect(button('Next')).toHaveCount(0)
    await page.goto(detail.pathname.replace(/\/edit$/, '') + detail.search)
    await expect(page).toHaveURL(detail.href)
    await expect(introduction).toBeEditable()
    await expect(page.locator('dl')).toContainText('gbif:900056')
    await button('Sources & range').click()
    for (const term of ['Name verified', 'Fixture v2', 'Fixture credit'])
      await expect(page.getByText(term, { exact: false }).first()).toBeVisible()
    await openSpeciesMenu(page)
    await row.getByRole('button', { name: 'Edit', exact: true }).click()
    await expect(page).toHaveURL(detail.href)
    const original = await introduction.inputValue()
    await introduction.fill('Discard this change')
    const editURL = page.url()
    const leaving = page.waitForEvent('dialog')
    await page.evaluate(() => window.history.back())
    const confirmation = await leaving
    expect(confirmation.type()).toBe('confirm')
    await confirmation.dismiss()
    await expect(page).toHaveURL(editURL)
    await expect(introduction).toHaveValue('Discard this change')
    await button('Sources & range').click()
    await expect(button('Sources & range')).toHaveAttribute('aria-pressed', 'true')
    await expect(button('Save draft')).toHaveCount(0)
    await expect(button('Preview')).toHaveCount(0)
    await expect(button('Add map')).toBeInViewport({ ratio: 1 })
    await expect(page).toHaveURL(/tab=sources/)
    await page.goBack()
    await expect(introduction).toHaveValue('Discard this change')
    await page.goForward()
    await expect(button('Add map')).toBeVisible()
    await button('Field guide & attributes').click()
    await expect(introduction).toHaveValue('Discard this change')
    await expect(button('Save draft')).toBeEnabled()
    await expect(button('Preview')).toBeDisabled()
    await introduction.fill(original)
    await expect(button('Save draft')).toBeDisabled()
    await expect(button('Preview')).toBeEnabled()
    await introduction.fill('Discard this change')
    page.once('dialog', (dialog) => dialog.dismiss())
    await button('Back to list').click()
    await expect(introduction).toHaveValue('Discard this change')
    page.once('dialog', (dialog) => dialog.accept())
    await button('Discard changes').click()
    await expect(button('Save draft')).toBeDisabled()
    await expect(introduction).toBeEditable()
    await expect(introduction).toHaveValue(original)
    localSql("delete from public.admin_grants where email=:'email'", { email })
    await expect(page.getByRole('heading', { name: 'Access no longer available' })).toBeVisible()
    await expect(page.getByText('Fixture credit')).toHaveCount(0)
  } finally {
    localSql(
      "delete from public.catalog_drafts where source_id='gbif:900056'; delete from public.admin_grants where email=:'email'",
      { email },
    )
  }
})

test('two editors compare a partial bilingual draft before reapplying local changes', async ({
  page,
  browser,
}) => {
  const { localSql } = await import('../../fixtures/services')
  const peer = await browser.newPage({ viewport: { width: 1440, height: 960 } })
  const id = randomUUID()
  localSql(
    `insert into public.catalog_drafts(species_id,scientific_name,synonyms,source)
 values(:'id','Fixture manual','{}','{"provider":"gbif","externalId":"900054","url":"https://www.gbif.org/species/900054","version":"v1","date":"2026-12-19","license":"CC BY","attribution":"Editor","processing":"Verified"}')`,
    { id },
  )
  const button = (p: typeof page, name: string) => p.getByRole('button', { name, exact: true })
  try {
    for (const p of [page, peer]) {
      const email = randomUUID() + '@example.test'
      localSql("insert into public.admin_grants(email) values (:'email')", { email })
      await p.goto('http://127.0.0.1:3048/')
      await p.getByLabel('Email', { exact: true }).fill(email)
      await button(p, 'Send code').click()
      await expect(p.getByLabel('Email code')).toBeVisible()
      await p.getByLabel('Email code').fill(await adminCode(email))
      await openSpeciesMenu(p)
      await p.getByLabel('Search catalog').fill('Fixture manual')
      await p
        .getByRole('row')
        .filter({ hasText: 'Fixture manual' })
        .getByRole('button', { name: 'Edit' })
        .click()
      await expect(p.getByLabel('Introduction')).toHaveValue('')
    }
    await page.getByLabel('Introduction').fill('First editor')
    await button(page, 'Save draft').click()
    await expect(page.getByRole('status').filter({ hasText: /^Saved$/ })).toBeVisible()
    await peer.getByLabel('Species trait').fill('Second editor')
    await button(peer, 'Facts & clues').click()
    await button(peer, '+ Add clue').click()
    await peer.getByLabel('Clue 1', { exact: true }).fill('Look for tracks')
    await button(peer, 'Simplified Chinese').click()
    await peer.getByLabel('Clue 1', { exact: true }).fill('看看脚印')
    await button(peer, 'Save draft').click()
    await button(peer, 'Keep editing').click()
    await expect(peer.getByLabel('Clue 1', { exact: true })).toHaveValue('看看脚印')
    await button(peer, 'Save draft').click()
    await button(peer, 'Compare changes').click()
    await expect(peer.getByRole('dialog')).toContainText('First editor')
    await peer.getByLabel('Use mine · Species trait · en').check()
    await peer.getByLabel('Use mine · Clues').check()
    await button(peer, 'Apply to draft').click()
    await button(peer, 'Save draft').click()
    await expect(peer.getByRole('status').filter({ hasText: /^Saved$/ })).toBeVisible()
    await button(page, 'Back to list').click()
    await page
      .getByRole('row')
      .filter({ hasText: 'Fixture manual' })
      .getByRole('button', { name: 'Edit', exact: true })
      .click()
    await expect(page.getByLabel('Introduction')).toHaveValue('First editor')
    await expect(page.getByLabel('Species trait')).toHaveValue('Second editor')
    await button(page, 'Facts & clues').click()
    await expect(page.getByLabel('Clue 1', { exact: true })).toHaveValue('Look for tracks')
    await button(page, 'Simplified Chinese').click()
    await expect(page.getByLabel('Clue 1', { exact: true })).toHaveValue('看看脚印')
  } finally {
    await peer.close()
    localSql(
      "delete from public.catalog_revisions where species_id=:'id'; delete from public.catalog_drafts where species_id=:'id'",
      { id },
    )
  }
})

test('budget changes require confirmation, survive failure and recover a lost receipt', async ({
  page,
}) => {
  const { localSql } = await import('../../fixtures/services')
  const email = randomUUID() + '@example.test'
  localSql("insert into public.admin_grants(email) values (:'email')", { email })
  await page.goto('/')
  await page.getByLabel('Email', { exact: true }).fill(email)
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await button('Send code').click()
  await expect(page.getByLabel('Email code')).toBeVisible()
  await page.getByLabel('Email code').fill(await adminCode(email))
  await button('Usage & Budget').click()
  await button('Catalog costs').click()
  await expect(button('Catalog costs')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('heading', { name: 'Model calls · Ledger' })).toBeVisible()
  await expect(button('Budget settings')).toHaveCount(0)
  await button('Settings').click()
  const dialog = page.getByRole('dialog')
  const scans = page.getByRole('switch', { name: 'New scans' })
  const daily = page.getByLabel('Daily free scans per player')
  const common = page.getByLabel('Common', { exact: true })
  const level = page.getByLabel('XP to next level')
  await scans.click()
  const previousDaily = await daily.inputValue()
  await daily.fill('7')
  await button('Discard changes').click()
  await expect(daily).toHaveValue(previousDaily)
  await expect(scans).toBeChecked()
  await expect(button('Save changes')).toBeDisabled()
  await scans.click()
  await daily.fill('7')
  await common.fill('20')
  await level.fill('0')
  await button('Save changes').click()
  await expect(page.getByRole('main').getByRole('alert')).toContainText('whole number')
  await level.fill('120')
  await button('Save changes').click()
  await expect(dialog).toContainText('Accepted scans continue')
  await expect(dialog).toContainText('5 to 7')
  await expect(dialog).toContainText('next game day')
  await expect(dialog).toContainText('10 XP to 20 XP')
  await expect(dialog).toContainText('newly generated cards')
  await expect(dialog).toContainText('120 × current level')
  await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(daily).toHaveValue('7')
  await expect(scans).not.toBeChecked()
  await page.route(
    '**/v1/admin/settings',
    (route) => route.fulfill({ status: 503, json: { code: 'unavailable' } }),
    { times: 1 },
  )
  await button('Save changes').click()
  await dialog.getByRole('button', { name: 'Save changes' }).click()
  await expect(dialog).toContainText('Settings not saved')
  await button('Back to edits').click()
  await expect(common).toHaveValue('20')
  await expect(level).toHaveValue('120')
  await expect(scans).not.toBeChecked()
  localSql('update public.scan_policy set revision=gen_random_uuid()')
  await button('Save changes').click()
  await dialog.getByRole('button', { name: 'Save changes' }).click()
  await expect(dialog).toContainText('Another administrator changed the settings')
  await button('Back to edits').click()
  await expect(common).toHaveValue('20')
  await expect(daily).toHaveValue('7')
  await expect(scans).not.toBeChecked()
  const catalogBudget = page.getByRole('region', { name: 'Catalog production budget' })
  const amount = catalogBudget.getByLabel('Daily limit')
  const nextLimit = (await amount.inputValue()) === '5.00' ? '6.00' : '5.00'
  await amount.fill(nextLimit)
  await catalogBudget.getByLabel('Notify by email').fill(email)
  await button('Save changes').click()
  await expect(dialog).toContainText('5 to 7')
  await expect(dialog).toContainText('$' + nextLimit)
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(daily).toHaveValue('7')
  await expect(amount).toHaveValue(nextLimit)
  await page.reload()
  await amount.fill('-1')
  await catalogBudget.getByLabel('Notify by email').fill(email)
  await button('Save changes').click()
  await expect(catalogBudget.getByRole('alert')).toContainText('non-negative')
  await amount.fill(nextLimit)
  await button('Save changes').click()
  await expect(dialog).toContainText('$' + nextLimit)
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(amount).toHaveValue(nextLimit)
  await button('Save changes').click()
  let attempts = 0
  await page.route('**/v1/admin/settings', async (route) => {
    if (route.request().method() !== 'PATCH') return route.continue()
    if (++attempts === 1) return route.fulfill({ status: 503, json: { code: 'unavailable' } })
    if (attempts === 2) return route.fulfill({ status: 504, json: {} })
    if (attempts === 3) return route.abort()
    await route.fetch()
    await route.abort()
  })
  const save = dialog.getByRole('button', { name: 'Save changes' })
  await save.click()
  await expect(dialog).toContainText('Settings not saved')
  await expect(dialog).toContainText('$' + nextLimit)
  await button('Try again').click()
  await save.click()
  for (let i = 0; i < 2; i++) {
    await expect(dialog).toContainText('Check save status')
    await button('Try again').click()
    await save.click()
  }
  await expect(dialog).toContainText('Settings saved')
  await button('Close').click()
  await expect(amount).toHaveValue(nextLimit)
  await expect(catalogBudget.getByLabel('Notify by email')).toHaveValue(email)
  expect(
    localSql(
      "select count(*) from public.budget_changes where requested->>'email'=:'email' and result='saved'",
      { email },
    ),
  ).toBe('1')
})

test('artwork review preserves manual edits and only explicit drawing spends catalog budget', async ({
  page,
}) => {
  const { localSql } = await import('../../fixtures/services')
  const email = randomUUID() + '@example.test'
  const id = randomUUID()
  const prior = localSql('select daily_limit_micros from public.catalog_policy')
  localSql(
    `insert into public.admin_grants(email) values(:'email');
    insert into public.published_scan_species(species_id,release_id,source_ids,scientific_name,zh,en,collecting,rarity)
    values(:'id',gen_random_uuid(),array[:'id'],'Fixture artwork','家猫','Cat',false,'rare');
    update public.catalog_policy set daily_limit_micros=10000000`,
    { email, id },
  )
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const bills = () =>
    localSql(
      "select count(*) from public.catalog_calls c join public.catalog_drawings d on c.task=d.id where species_id=:'id'",
      { id },
    )
  try {
    await page.goto('/')
    await page.getByLabel('Email', { exact: true }).fill(email)
    await button('Send code').click()
    await expect(page.getByLabel('Email code')).toBeVisible()
    await page.getByLabel('Email code').fill(await adminCode(email))
    await openSpeciesMenu(page)
    await page
      .getByRole('row')
      .filter({ hasText: 'Fixture artwork' })
      .getByRole('button', { name: 'Edit' })
      .click()
    await page.getByLabel('Introduction').fill('Unsaved introduction')
    await expect(button('Edit entries')).toHaveCount(0)
    await button('Artwork').click()
    await expect(button('Save draft')).toHaveCount(0)
    await expect(page.getByText('Approval checks')).toHaveCount(0)
    await expect(page.getByRole('checkbox')).toHaveCount(0)
    await expect(page.getByLabel('Credit and usage rights')).toHaveCount(0)
    await expect(button('Adopt artwork')).toHaveCount(0)
    await button('Upload artwork').click()
    await button('Cancel').click()
    await button('AI drawing').click()
    await button('Cancel').click()
    expect(bills()).toBe('0')
    await button('AI drawing').click()
    await button('Start drawing').click()
    await button('Close').click()
    await expect(button('Adopt artwork')).toBeEnabled()
    await expect(page.getByRole('img', { name: 'Silhouette 24' })).toHaveAttribute('width', '24')
    await expect(page.getByRole('checkbox')).toHaveCount(0)
    await page.getByLabel('Credit and usage rights').fill('Original local fixture')
    await button('Adopt artwork').click()
    await button('Keep current').click()
    await expect(page.getByText('Candidate', { exact: true })).toBeVisible()
    await button('Adopt artwork').click()
    const concurrentEdit = async (version: number) => {
      const response = await page.request.post(
        process.env.NEXT_PUBLIC_API_URL + '/v1/admin/drafts/' + id + '/assets',
        {
          headers: { Origin: 'http://127.0.0.1:3048' },
          data: { action: 'hide', version },
        },
      )
      expect(response.status()).toBe(200)
    }
    await concurrentEdit(1)
    await button('Confirm adoption').click()
    await expect(page.getByText('Artwork changed. Review the latest selection.')).toBeVisible()
    await button('Review source records').click()
    await button('Artwork').click()
    await expect(page.getByLabel('Credit and usage rights')).toHaveValue('Original local fixture')
    await expect(button('Adopt artwork')).toBeEnabled()
    await expect(page.getByRole('checkbox')).toHaveCount(0)
    await button('Adopt artwork').click()
    await button('Confirm adoption').click()
    await expect(page.getByText('Adopted', { exact: true })).toBeVisible()
    await expect(
      page.getByText('Credit and usage rights · Original local fixture', { exact: true }),
    ).toBeVisible()
    await button('Drawing history').click()
    await expect(page.getByRole('dialog')).toContainText('Completed')
    await button('Close').click()
    await button('Field guide & attributes').click()
    await expect(page.getByLabel('Introduction')).toHaveValue('Unsaved introduction')
    await button('Sources & range').click()
    await button('Add map').click()
    await expect(button('Save range')).toBeDisabled()
    const file = page.getByLabel(/GeoJSON · MultiPolygon/)
    const source = { en: 'Synthetic', zh: '示例' }
    const geojson = JSON.stringify({
      type: 'Feature',
      properties: { source, precision: source },
      geometry: {
        type: 'MultiPolygon',
        coordinates: [
          [
            [
              [0, 0],
              [0, 2],
              [2, 0],
              [0, 0],
            ],
          ],
        ],
      },
    })
    await file.setInputFiles({
      name: 'sample.geojson',
      mimeType: 'application/geo+json',
      buffer: Buffer.from(geojson),
    })
    for (const [field, value] of Object.entries({
      'Original URL': 'https://example.test',
      'Source version': 'test',
      'Retrieved · UTC': '2026-12-19',
      License: 'CC0',
      Attribution: 'Example',
      Processing: 'No edits',
    }))
      await page.getByLabel(field, { exact: true }).fill(value)
    await page.getByRole('checkbox').check()
    await concurrentEdit(3)
    await button('Save range').click()
    await expect(page.getByRole('main').getByRole('alert')).toContainText('Sources changed')
    await expect(file).toHaveValue(/sample.geojson$/)
    await expect(page.getByLabel('Attribution', { exact: true })).toHaveValue('Example')
    await expect(page.getByRole('checkbox')).not.toBeChecked()
    await page.getByRole('checkbox').check()
    await button('Save range').click()
    await expect(button('Inspect current GeoJSON')).toBeVisible()
    await expect(button('Replace map')).toBeEnabled()
    await button('Hide range').click()
    await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click()
    await expect(button('Inspect current GeoJSON')).toBeVisible()
    expect(bills()).toBe('1')
  } finally {
    localSql(
      `delete from public.catalog_calls where task in (select id from public.catalog_drawings where species_id=:'id');
      delete from public.catalog_drawings where species_id=:'id';
      delete from public.catalog_asset_revisions where species_id=:'id';
      delete from public.published_scan_species where species_id=:'id';
      delete from public.admin_grants where email=:'email';
      update public.catalog_policy set daily_limit_micros=:'prior'`,
      { email, id, prior },
    )
  }
})

test('A115 compares one language at a time and recovers a lost generation response', async ({
  page,
}) => {
  const { localSql } = await import('../../fixtures/services')
  const email = randomUUID() + '@example.test'
  const id = randomUUID()
  const prior = localSql('select daily_limit_micros from public.catalog_policy')
  const sql = (query: string) => localSql(query, { email, id, prior })
  sql(`insert into public.admin_grants(email) values(:'email');
    insert into public.catalog_drafts(species_id,scientific_name,synonyms,source)
    values(:'id','Fixture feline','{}','{"provider":"gbif","externalId":"900085","url":"https://www.gbif.org/species/900085","version":"v1","date":"2026-12-19","license":"CC0","attribution":"Editor","processing":"Verified"}');
    update public.catalog_policy set daily_limit_micros=10000000`)
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  try {
    await page.goto('/')
    await page.getByLabel('Email', { exact: true }).fill(email)
    await button('Send code').click()
    await expect(page.getByLabel('Email code')).toBeVisible()
    await page.getByLabel('Email code').fill(await adminCode(email))
    await openSpeciesMenu(page)
    await page
      .getByRole('row')
      .filter({ hasText: 'Fixture feline' })
      .getByRole('button', { name: 'Edit' })
      .click()
    await page.getByLabel('Introduction').fill('Manual introduction')
    await page.getByLabel('Species trait').fill('Manual trait')
    await expect(button('Compare suggestions')).toHaveCount(0)
    await expect(page.getByText('Changes save automatically')).toHaveCount(0)
    await expect(page.locator('footer:visible').getByText('Saved', { exact: true })).toBeVisible()
    await button('Facts & clues').click()
    await page.getByRole('button', { name: 'Regenerate', exact: true }).last().click()
    await page.route(
      '**/drafts/*/generate',
      async (route) => {
        await route.fetch()
        await route.abort()
      },
      { times: 1 },
    )
    await button('Generate').click()
    await button('Check request').click()
    await expect(page.getByRole('dialog')).toContainText('ears')
    await button('Replace this content').click()
    await expect(page.getByLabel('Clue 2', { exact: true })).toHaveValue(/ears/)
    await button('Simplified Chinese').click()
    await expect(page.getByLabel('Clue 2', { exact: true })).toHaveValue(/耳朵/)
    await button('Field guide & attributes').click()
    await button('English').click()
    await expect(page.getByLabel('Introduction')).toHaveValue('Manual introduction')
    await expect(page.getByLabel('Species trait')).toHaveValue('Manual trait')
    expect(
      sql(
        "select count(*) from public.catalog_calls c join public.catalog_generations g on c.task=g.id where species_id=:'id'",
      ),
    ).toBe('1')
  } finally {
    sql(`delete from public.catalog_calls where task in (select id from public.catalog_generations where species_id=:'id');
    delete from public.catalog_generations where species_id=:'id';
    delete from public.catalog_revisions where species_id=:'id';
    delete from public.catalog_drafts where species_id=:'id';
    delete from public.admin_grants where email=:'email';
    update public.catalog_policy set daily_limit_micros=:'prior'`)
  }
})

test('A114 restores an interrupted batch from history and retries just its failed clues', async ({
  page,
}) => {
  const { localSql } = await import('../../fixtures/services')
  const email = randomUUID() + '@example.test'
  const prior = localSql('select daily_limit_micros from public.catalog_policy')
  const sql = (query: string) => localSql(query, { email, prior })
  sql(`insert into public.admin_grants(email) values(:'email');
    update public.catalog_policy set daily_limit_micros=10000000`)
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  try {
    await page.goto('/')
    await page.getByLabel('Email', { exact: true }).fill(email)
    await button('Send code').click()
    await expect(page.getByLabel('Email code')).toBeVisible()
    await page.getByLabel('Email code').fill(await adminCode(email))
    await openSpeciesMenu(page)
    await expect(button('Task history')).toHaveCount(0)
    const create = page.getByRole('button', { name: 'New species', exact: true })
    await expect(create).toBeInViewport({ ratio: 1 })
    await expect(button('List')).toHaveCount(0)
    await expect(button('Cards')).toHaveCount(0)
    await expect(page.getByRole('heading', { name: /Species catalog/ })).toBeVisible()
    await expect(page.getByRole('table', { name: 'Species catalog' })).toBeVisible()
    await button('New species').click()
    await expect(button('Start generation')).toBeDisabled()
    await page.getByLabel('Common or scientific names').fill('Felis catus\nMissing species')
    let queued: object = {}
    await page.route('**/v1/admin/batches', async (route) => {
      if (route.request().method() !== 'POST') return route.continue()
      queued = await (await route.fetch()).json()
      await route.abort()
    })
    await button('Start generation').click()
    await expect(button('Check again')).toBeVisible()
    await page.route(
      '**/v1/admin/operations/*',
      async (route) => {
        const response = await route.fetch()
        expect(response.status()).toBe(200)
        await route.fulfill({ json: queued })
      },
      { times: 1 },
    )
    await button('Check again').click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(page.getByText('Duplicates skipped · 1')).toBeVisible()
    await expect(page.getByRole('status').getByRole('button', { name: 'Felis catus' })).toBeVisible()
    await button('Dismiss').click()
    // An earlier text-only request left one failed module before the admin returned.
    const legacy = await page.request.post(process.env.NEXT_PUBLIC_API_URL + '/v1/admin/batches', {
      headers: { Origin: 'http://127.0.0.1:3048' },
      data: { requestId: randomUUID(), names: ['Erithacus rubecula'] },
    })
    expect(legacy.ok()).toBe(true)
    await page.goto('/species/batches')
    await expect(page).toHaveURL('/species/catalog')
    await expect(button('Retry · Clues')).toBeVisible({ timeout: 10000 })
    await page.getByRole('button', { name: /^Needs attention/ }).click()
    await expect(button('Retry · Facts')).toHaveCount(0)
    await button('Add a source').click()
    await expect(page.getByLabel('Scientific name', { exact: true })).toHaveValue('Missing species')
    await button('Cancel').click()
    await page.route(
      '**/batches/*/retry',
      async (route) => {
        await route.fetch()
        await route.abort()
      },
      { times: 1 },
    )
    await button('Retry · Clues').click()
    await expect(button('Cancel')).toBeFocused()
    await page.keyboard.press('Escape')
    await button('Retry · Clues').click()
    await button('Confirm retry').click()
    await button('Check again').click()
    await expect(button('Retry · Clues')).toHaveCount(0)
    await page
      .getByRole('row')
      .filter({ hasText: 'Erithacus rubecula' })
      .getByRole('button', { name: 'Edit', exact: true })
      .click()
    await expect(page.getByRole('heading', { name: 'Erithacus rubecula' })).toBeVisible()
    expect(
      sql(`select count(*),sum(actual_micros) from public.catalog_calls c join public.catalog_generations g on g.id=c.task
      join public.admin_grants a on a.id=g.editor where a.email=:'email'`),
    ).toBe('2|2000')
  } finally {
    sql(`create temporary table touched as select species_id from public.catalog_generations g join public.admin_grants a on a.id=g.editor where a.email=:'email';
      delete from public.catalog_calls where task in (select id from public.catalog_generations join touched using(species_id));
      delete from public.catalog_generations where species_id in (select species_id from touched);
      delete from public.catalog_revisions where species_id in (select species_id from touched);
      delete from public.catalog_drafts where species_id in (select species_id from touched);
      delete from public.catalog_batches where editor in (select id from public.admin_grants where email=:'email');
      delete from public.admin_grants where email=:'email';
      update public.catalog_policy set daily_limit_micros=:'prior'`)
  }
})

test('automatic catalog intake deduplicates names and leaves checked drafts for a human', async ({
  page,
}) => {
  const { localSql } = await import('../../fixtures/services')
  const email = randomUUID() + '@example.test'
  const prior = localSql('select daily_limit_micros from public.catalog_policy')
  const sql = (query: string) => localSql(query, { email, prior })
  sql(
    "insert into public.admin_grants(email) values(:'email');update public.catalog_policy set daily_limit_micros=10000000",
  )
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  try {
    await page.goto('/species/catalog')
    await page.getByLabel('Email', { exact: true }).fill(email)
    await button('Send code').click()
    await page.getByLabel('Email code').waitFor()
    await page.getByLabel('Email code').fill(await adminCode(email))
    await button('New species').click()
    await page
      .getByRole('dialog')
      .locator('textarea')
      .fill('大熊猫\nGiant panda\nRed panda\nErithacus rubecula\nUnknown taxon')
    const intake = page.getByRole('dialog')
    for (const [name, count] of [
      ['Matched', '3'],
      ['Duplicates', '1'],
      ['Unresolved', '1'],
    ] as const) {
      await expect(
        intake.getByRole('group', { name, exact: true }).getByText(count, { exact: true }),
      ).toBeVisible()
    }
    await button('Start generation').click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(page.getByRole('checkbox', { name: 'Ailuropoda melanoleuca' })).toBeVisible({
      timeout: 12000,
    })
    await expect(page.getByRole('checkbox', { name: 'Ailurus fulgens' })).toBeVisible()
    await expect(page.getByRole('checkbox', { name: 'Erithacus rubecula' })).toBeVisible({
      timeout: 12000,
    })
    expect(
      sql(
        "select count(*) from public.catalog_generations g join public.admin_grants a on a.id=g.editor where a.email=:'email' and g.scientific_name='Erithacus rubecula'",
      ),
    ).toBe('2')
    await page.getByLabel('Search catalog').fill('Ailu')
    await page.getByLabel(/Select all passing/).check()
    await button('Publish selected (2)').click()
    await expect(page.getByRole('dialog')).toContainText('Giant panda')
    await button('Cancel').click()
    expect(
      sql(
        "select count(*) from public.published_scan_species where scientific_name in ('Ailurus fulgens','Ailuropoda melanoleuca')",
      ),
    ).toBe('0')
    await page.getByRole('button', { name: /Giant panda/ }).click()
    await expect(page.getByLabel('Introduction')).toBeEditable()
    await button('Preview').click()
    await expect(button('Approve and publish')).toBeEnabled()
    await expect(button('Test samples')).toHaveCount(0)
    await expect(page.getByRole('checkbox')).toHaveCount(0)
  } finally {
    sql(`create temporary table touched as select species_id from public.catalog_generations g join public.admin_grants a on a.id=g.editor where a.email=:'email';
 delete from public.catalog_calls where task in (select id from public.catalog_generations join touched using(species_id) union select id from public.catalog_drawings join touched using(species_id));
 delete from public.catalog_drawings where species_id in (select species_id from touched);
 delete from public.catalog_asset_revisions where species_id in (select species_id from touched);
 delete from public.catalog_generations where species_id in (select species_id from touched);
 delete from public.catalog_revisions where species_id in (select species_id from touched);
 delete from public.catalog_drafts where species_id in (select species_id from touched);
 delete from public.catalog_batches where editor in (select id from public.admin_grants where email=:'email');
 delete from public.admin_grants where email=:'email';
 update public.catalog_policy set daily_limit_micros=:'prior'`)
  }
})
