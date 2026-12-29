import { visibility } from './visibility'
import { openSpeciesMenu } from './species-menu'
import { expect, test, type Page } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { adminCode } from '../../helpers/mail'
import { checkEntry } from '../../helpers/entry'

test.use({ baseURL: 'http://127.0.0.1:3048', viewport: { width: 1440, height: 960 } })
const email = 'admin@example.test'
const challenge = { challengeId: 'test', resendAfter: 0, expiresIn: 600 }

function mockDashboardOutage(page: Page) {
  return page.route('**/v1/admin/dashboard/growth*', (route) =>
    route.fulfill({ status: 503, json: { code: 'unavailable' } }),
  )
}

function gate() {
  let release!: () => void
  const pending = new Promise<void>((resolve) => {
    release = resolve
  })
  return { pending, release }
}

test('Enter retries a completed code after a temporary failure', async ({ page }) => {
  await page.route('**/v1/admin/session', (route) =>
    route.fulfill({ status: 401, json: { code: 'unauthorized' } }),
  )
  await page.route('**/auth/challenges', (route) => route.fulfill({ json: challenge }))
  const attempts: string[] = []
  await page.route('**/auth/sessions', (route) => {
    attempts.push(route.request().postDataJSON().code)
    return attempts.length === 1
      ? route.fulfill({ status: 503, json: { code: 'unavailable' } })
      : route.fulfill({ status: 401, json: { code: 'wrong_code' } })
  })
  await page.goto('/')
  await page.getByLabel('Email', { exact: true }).fill(email)
  await page.getByRole('button', { name: 'Send code' }).click()
  const digits = page.getByLabel('Email code')
  await digits.fill('012345')
  const error = page.getByRole('main').getByRole('alert')
  await expect(error).toContainText('Service unavailable')
  await digits.press('Enter')
  await expect(error).toContainText('Incorrect code')
  expect(attempts).toEqual(['012345', '012345'])
})

test('a late sign-in while hidden cannot expose the workspace before a fresh check', async ({
  page,
}) => {
  const login = gate()
  const check = gate()
  const started = gate()
  await page.route('**/v1/admin/session', (route) =>
    route.fulfill({ status: 401, json: { code: 'unauthorized' } }),
  )
  await page.route('**/auth/challenges', (route) => route.fulfill({ json: challenge }))
  await page.route('**/auth/sessions', async (route) => {
    await login.pending
    await route.fulfill({ json: { email, expiresAt: new Date(Date.now() + 60000).toISOString() } })
  })
  await page.goto('/')
  await page.getByLabel('Email', { exact: true }).fill(email)
  await page.getByRole('button', { name: 'Send code' }).click()
  await page.getByLabel('Email code').fill('123456')
  await page.route('**/v1/admin/session', async (route) => {
    started.release()
    await check.pending
    await route.fulfill({ status: 401, json: { code: 'unauthorized' } })
  })
  await visibility(page, true)
  login.release()
  try {
    await expect(page.getByLabel('Email code')).toHaveCount(0)
    await expect(page.getByText(email)).toHaveCount(0)
    await visibility(page, false)
    await started.pending
    await expect(page.getByText(email)).toHaveCount(0)
  } finally {
    check.release()
  }
  await expect(page.getByRole('heading', { name: 'Access no longer available' })).toBeVisible()
  await expect(page.getByText(email)).toHaveCount(0)
})

test('failed resend after expiry shows the latest reason until a new code is sent', async ({ page }) => {
  await page.route('**/v1/admin/session', (route) =>
    route.fulfill({ status: 401, json: { code: 'unauthorized' } }),
  )
  await page.route('**/auth/challenges', (route) =>
    route.fulfill({ json: { ...challenge, expiresIn: 0 } }),
  )
  await page.goto('/')
  await page.getByLabel('Email', { exact: true }).fill(email)
  await page.getByRole('button', { name: 'Send code' }).click()
  const alert = page.getByRole('main').getByRole('alert')
  await expect(alert).toContainText('expired')
  const resend = page.getByRole('button', { name: 'Send new code' })
  for (const [status, code, text] of [
    [503, 'unavailable', 'Service unavailable'],
    [429, 'rate_limited', 'Please wait'],
    [403, 'forbidden', 'not authorized'],
  ] as const) {
    await page.route('**/auth/challenges', (route) => route.fulfill({ status, json: { code } }), {
      times: 1,
    })
    await resend.click()
    await expect(alert).toContainText(text)
  }
  await page.route('**/auth/challenges', (route) =>
    route.fulfill({ json: { ...challenge, challengeId: 'fresh' } }),
  )
  await resend.click()
  await expect(page.getByText(/A new code was sent/)).toBeVisible()
  await expect(alert).toHaveCount(0)
})

test('a session past its stated deadline returns to sign-in without claiming revocation', async ({
  page,
}) => {
  await page.route('**/v1/admin/session', (route) =>
    route.fulfill({ status: 401, json: { code: 'unauthorized' } }),
  )
  await page.route(
    '**/v1/admin/session',
    (route) => route.fulfill({ json: { email, expiresAt: new Date(Date.now() + 1000).toISOString() } }),
    { times: 1 },
  )
  await mockDashboardOutage(page)
  await page.goto('/')
  await expect(page.getByText(email)).toBeVisible()
  await expect(page.getByLabel('Email', { exact: true })).toBeVisible()
  await expect(page.getByText(email)).toHaveCount(0)
})

test('opening a hidden page defers the first session read until it is visible', async ({ page }) => {
  await page.addInitScript(() =>
    Object.defineProperty(document, 'hidden', { configurable: true, value: true }),
  )
  let reads = 0
  await page.route('**/v1/admin/session', (route) => {
    reads++
    return route.fulfill({ json: { email, expiresAt: new Date(Date.now() + 60000).toISOString() } })
  })
  await mockDashboardOutage(page)
  await page.goto('/')
  await page.evaluate(() => document.fonts.ready)
  await expect(page.getByText(email)).toHaveCount(0)
  await visibility(page, false)
  await expect(page.getByText(email)).toBeVisible()
  expect(reads).toBe(1)
})

for (const locale of ['en-US', 'zh-CN']) {
  test.describe('A101 ' + locale, () => {
    test.use({ locale, hasTouch: false })
    test('public entry translation and layout', async ({ page }, info) => {
      await checkEntry(page, info, 'A101', locale === 'zh-CN')
    })
  })
}

test('retry checks access after an outage and ends an unconfirmed sign-out', async ({ page }) => {
  let attempts = 0
  await page.route('**/v1/admin/session', (route) => {
    if (route.request().method() === 'DELETE') {
      attempts++
      return attempts === 1
        ? route.fulfill({ status: 503, json: { code: 'unavailable' } })
        : route.fulfill({ status: 204 })
    }
    return route.fulfill({ json: { email, expiresAt: new Date(Date.now() + 60000).toISOString() } })
  })
  await page.route(
    '**/v1/admin/session',
    (route) => route.fulfill({ status: 503, json: { code: 'unavailable' } }),
    { times: 1 },
  )
  await mockDashboardOutage(page)
  await page.goto('/')
  const error = page.getByRole('main').getByRole('alert')
  const retry = page.getByRole('button', { name: 'Retry' })
  await expect(error).toContainText('Unable to check access')
  await retry.press('Enter')
  await page
    .locator('header')
    .getByRole('button', { name: /@example.test/ })
    .click()
  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(error).toContainText('Sign-out was not confirmed')
  await expect(page.getByText(email)).toHaveCount(0)
  await retry.press('Enter')
  await expect(page.getByLabel('Email', { exact: true })).toHaveValue('')
  expect(attempts).toBe(2)
})

test('a previous budget session cannot displace a hidden catalog draft after signing in again', async ({
  page,
}) => {
  const { localSql } = await import('../../fixtures/services')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  async function signIn() {
    const email = randomUUID() + '@example.test'
    localSql("insert into public.admin_grants(email) values (:'email')", { email })
    await page.getByLabel('Email', { exact: true }).fill(email)
    await button('Send code').click()
    const digits = page.getByLabel('Email code')
    await expect(digits).toBeVisible()
    await digits.fill(await adminCode(email))
  }
  await page.goto('/')
  await signIn()
  await button('Usage & Budget').click()
  await expect(page.getByRole('heading', { name: 'Today’s ledger' })).toBeVisible()
  await expect(button('Budget settings')).toHaveCount(0)
  await page
    .locator('header')
    .getByRole('button', { name: /@example.test/ })
    .click()
  await button('Sign out').click()
  await signIn()
  await openSpeciesMenu(page)
  await page.getByLabel('Search catalog').fill('Felis catus')
  await page
    .getByRole('row')
    .filter({ hasText: 'Felis catus' })
    .getByRole('button', { name: 'Edit' })
    .click()
  const intro = page.getByLabel('Introduction')
  await intro.fill('Unsaved text')
  await visibility(page, true)
  await expect(intro).toHaveCount(0)
  await visibility(page, false)
  await expect(intro).toHaveValue('Unsaved text')
})

test('A102 switches UTC periods, separates saves, and shows missing costs and empty rates', async ({
  page,
}) => {
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await page.route('**/v1/admin/session', (route) =>
    route.fulfill({ json: { email, expiresAt: new Date(Date.now() + 60000).toISOString() } }),
  )
  const budget = {
    unknownCalls: 1,
    reviewing: 10000000,
    reserved: 0,
    settled: 0,
    scans: 120,
    cards: 100,
    manual: 65,
    limitMicros: 10000000,
    available: 0,
    alerts: [{ threshold: 80, sentAt: '2026-12-15T15:00:00Z' }],
    limited: true,
  }
  await page.route('**/v1/admin/dashboard/growth*', (route) => {
    const week = new URL(route.request().url()).searchParams.get('days') === '7'
    const trend = Array.from({ length: week ? 7 : 30 }, (_, i) => ({
      day: new Date(Date.UTC(2026, 11, (week ? 9 : -14) + i)).toISOString().slice(0, 10),
      players: 2,
      scans: i === (week ? 6 : 29) ? 120 : 0,
      settled: i === (week ? 6 : 29) ? null : 0,
      unknown: i === (week ? 6 : 29) ? 1 : 0,
      reserved: 0,
    }))
    return route.fulfill({
      json: {
        trend,
        firstDay: trend[0]!.day,
        day: '2026-12-15',
        asOf: '2026-12-15T15:45:00Z',
        registered: 1284,
        growth: {
          previous: { players: 1, active: null, scans: 150, saves: 0 },
          days: trend.map(({ day }, i) => ({
            day,
            active: i === 0 ? null : i === trend.length - 1 ? 412 : 10,
            firstCards: i === 0 ? null : 1,
            returned7: i === 0 ? null : 1,
            registered7: 4,
          })),
        },
        yesterday: 0,
        activity: { dau: 412, mau: 952, returned: 0 },
        processing: {
          received: 120,
          finished: 118,
          identified: 111,
          generated: 100,
          illustrations: 102,
          illustrated: 100,
          seconds: 18.4,
          exceptions: 2,
        },
        cohort: { made: 100, manual: 65, automatic: 20, discarded: 10, pending: 5, cancelled: 0 },
        saves: { total: 86, held: 85, manual: 65, automatic: 21, todayManual: 65, todayAutomatic: 21 },
        feedback: 4,
        scan: budget,
        catalog: budget,
        top: [{ id: 'cat', en: 'Cat', zh: '家猫', players: week ? 28 : 42 }],
      },
    })
  })
  await page.goto('/')
  const main = page.getByRole('main')
  await page.setViewportSize({ width: 1280, height: 720 })
  await expect(page.getByText('65 manual · 21 automatic')).toBeVisible()
  await expect(page.getByText('New scans paused')).toBeVisible()
  await expect(page.getByText('Catalog production paused')).toBeVisible()
  await expect(page.getByRole('button', { name: /New today/ })).toContainText('+100%')
  await expect(page.getByRole('button', { name: /Active today/ })).toContainText('—')
  await expect(page.getByRole('button', { name: /Scans today/ })).toContainText('-20%')
  await expect(page.getByRole('button', { name: /Saved today/ })).toContainText('—')
  await expect(page.locator('section').filter({ hasText: 'Next-day return' })).toContainText('—')
  await page.evaluate(() => document.fonts.ready)
  await expect(
    main.getByRole('button', { name: /Scan budget used|Scan checks|Feedback today/ }),
  ).toHaveCount(0)
  async function fitsScreen(height: number) {
    expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(height)
    const bottom = await main
      .locator('section')
      .evaluateAll((panels) => Math.max(...panels.map((panel) => panel.getBoundingClientRect().bottom)))
    expect(bottom).toBeLessThanOrEqual(height)
  }
  async function fitsReport() {
    await expect(main.getByRole('table').first()).toBeVisible()
    await expect(main.getByText(/The period applies only/)).toHaveCount(0)
    for (const [width, height] of [
      [1920, 1080],
      [1280, 720],
    ] as const) {
      await page.setViewportSize({ width, height })
      const frame = main.locator('[data-workspace-scroll]')
      expect(await frame.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
      await expect(main.getByRole('table').first()).toBeInViewport()
    }
  }
  const plotHeights = () =>
    page
      .locator('figure svg')
      .evaluateAll((plots) => plots.map((plot) => plot.getBoundingClientRect().height))
  await expect(main).toContainText('Saved today from earlier batches: 1')
  await button('Dec 15').focus()
  await expect(main).toContainText('120 scans · 2 new players')
  await expect(main.locator('figure g[data-selected="true"]')).toHaveCount(2)
  const axes = await main
    .locator('figure svg')
    .evaluateAll((plots) =>
      plots.map((plot) => [plot.getBoundingClientRect().left, plot.getBoundingClientRect().width]),
    )
  expect(axes[0]).toEqual(axes[1])
  const compact = await plotHeights()
  expect(compact).toHaveLength(2)
  let previous = compact
  for (const [width, height] of [
    [1280, 720],
    [1280, 761],
    [1280, 800],
    [1280, 821],
    [1920, 1080],
  ] as const) {
    await page.setViewportSize({ width, height })
    await fitsScreen(height)
    const current = await plotHeights()
    expect(current).toHaveLength(2)
    for (const [i, value] of current.entries()) {
      expect(value).toBeGreaterThanOrEqual(previous[i]!)
      if (height === 1080) expect(value).toBeGreaterThan(compact[i]!)
    }
    previous = current
  }
  await page.setViewportSize({ width: 1280, height: 720 })
  await expect(page.locator('header time')).toHaveCount(0)
  await expect(page.locator('header').getByRole('button', { name: 'Full reports' })).toHaveCount(0)
  await expect(main.locator('time')).toContainText('15:45 UTC')
  await button('Full reports').press('Enter')
  await button('Costs & budgets').click()
  await expect(main).toContainText('Scan cost today')
  await button('Back to overview').click()
  await button('Full reports').press('Enter')
  await button('Player growth').click()
  await fitsReport()
  const trend = page.getByRole('combobox')
  await trend.selectOption('retention')
  await expect(page.getByRole('img', { name: /Day 7 retention/ })).toHaveAccessibleName(/25%/)
  await trend.selectOption('first')
  await expect(page.getByRole('img', { name: /First-card rate/ })).toHaveAccessibleName(/50%/)
  const daily = page.getByRole('table', { name: 'Daily details' })
  const rows = daily.locator('tbody tr')
  await expect(rows).toHaveCount(7)
  await expect(rows.first()).toContainText('Dec 15')
  await button('Date UTC').click()
  await expect(rows.first()).toContainText('Dec 9')
  await page.locator('summary').click()
  await expect(daily).toBeHidden()
  await button('Scan usage').click()
  await fitsReport()
  for (const value of ['111 / 118', '94.1%', '100 / 118', '84.7%', '100 / 102', '98%'])
    await expect(main).toContainText(value)
  await trend.selectOption('average')
  await expect(page.getByRole('img', { name: /Scans per active player/ })).toHaveAccessibleName(/0\.29/)
  await button('Costs & budgets').click()
  await fitsReport()
  await expect(main).toContainText('Unsettled')
  await button('30 days').click()
  await expect(page.locator('summary')).toContainText('Nov 16')
  await expect(rows).toHaveCount(30)
  await expect(rows.last()).toContainText('Nov 16')
  await button('Saves').click()
  await fitsReport()
  await expect(button('30 days')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByText('42', { exact: true })).toBeVisible()
  await expect(main).toContainText('85 / 100')
  await page.setViewportSize({ width: 800, height: 420 })
  await page.addStyleTag({ content: 'html{font-size:125%}' })
  await page
    .locator('header')
    .getByRole('button', { name: /@example.test/ })
    .click()
  await page.getByRole('button', { name: 'Language', exact: true }).click()
  await page.getByRole('button', { name: '简体中文', exact: true }).click()
  await expect(main).toContainText('当前持有')
  await expect(main).toContainText('85')
  await button('返回概览').click()
  await expect(page.getByText('28', { exact: true })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(800)
  await visibility(page, true)
  await expect(page.getByText('今日新增')).toHaveCount(0)
})

test('workspace navigation survives section changes, user refresh and category navigation', async ({
  page,
}) => {
  const { localSql } = await import('../../fixtures/services')
  const account = randomUUID() + '@example.test'
  localSql("insert into public.admin_grants(email) values (:'email')", { email: account })
  await page.goto('/')
  await page.getByLabel('Email', { exact: true }).fill(account)
  await page.getByRole('button', { name: 'Send code' }).click()
  const input = page.getByLabel('Email code')
  await expect(input).toBeFocused()
  await input.fill(await adminCode(account))

  const nav = page.getByRole('navigation', { name: 'Workspace', exact: true })
  const primary = [
    'Dashboard',
    'Users',
    'Scans',
    'Species',
    'Feedback',
    'Usage & Budget',
    'Settings',
    'Activity Logs',
  ]
  const paths = [
    '/',
    '/users',
    '/scans',
    '/species/catalog',
    '/feedback',
    '/budgets',
    '/settings',
    '/activity',
  ]
  const check = async (active: string, path = paths[primary.indexOf(active)]!) => {
    await expect(page).toHaveURL(path)
    await expect(page.locator('[data-slot="page-title"]:not(.sr-only)')).toHaveCount(0)
    await expect(nav.getByRole('button')).toHaveText(primary)
    await expect(nav.locator('[aria-current="page"]')).toHaveText(active)
  }
  await check('Dashboard')
  const select = async (name: string) => {
    await nav.getByRole('button', { name, exact: true }).click()
    await check(name)
  }
  await select('Users')
  const search = page.getByRole('searchbox')
  await search.fill('missing-' + account)
  const empty = page.getByText(/No users found/)
  await expect(empty).toBeVisible()
  const reload = page.waitForResponse(
    (r) => new URL(r.url()).pathname === '/v1/admin/players' && r.request().method() === 'GET',
  )
  await page.locator('header').getByRole('button', { name: 'Users' }).click()
  expect((await reload).status()).toBe(200)
  await expect(search).toHaveValue('missing-' + account)
  await expect(empty).toBeVisible()
  const collapse = page.getByRole('button', { name: 'Collapse sidebar' })
  const expand = page.getByRole('button', { name: 'Expand sidebar' })
  const contentWidth = () => page.locator('header').evaluate((header) => header.clientWidth)
  const initialWidth = await contentWidth()
  await collapse.press('Enter')
  await expect(expand).toHaveAttribute('aria-expanded', 'false')
  expect(await contentWidth()).toBeGreaterThan(initialWidth)
  await expect(search).toHaveValue('missing-' + account)
  await select('Feedback')
  await expect(expand).toBeVisible()
  await page.goBack()
  await check('Users')
  await page.goForward()
  await check('Feedback')
  await page.reload()
  await check('Feedback')
  await expect(expand).toBeVisible()
  await expand.click()
  await expect(collapse).toHaveAttribute('aria-expanded', 'true')
  expect(await contentWidth()).toBe(initialWidth)
  const parent = nav.getByRole('button', { name: 'Species', exact: true })
  await parent.click()
  await check('Feedback')
  const links = nav.getByRole('link')
  const labels = ['Species catalog', 'Categories']
  const slugs = ['catalog', 'categories']
  await expect(links).toHaveText(labels)
  await parent.click()
  await expect(links).toHaveCount(0)
  await check('Feedback')
  await parent.click()
  for (const i of [0, 1]) {
    const name = labels[i]!
    const path = '/species/' + slugs[i]
    await links.nth(i).click()
    await check(name, path)
    await page.reload()
    await check(name, path)
    if (name === 'Categories') {
      const status = page.getByRole('combobox', { name: 'Status' })
      await status.selectOption('disabled')
      await page.getByRole('button', { name: 'Reset filters' }).click()
      await expect(status).toHaveValue('all')
      const edit = page.getByRole('button', { name: 'Edit', exact: true }).first()
      await parent.click()
      await expect(page).toHaveURL(path)
      await parent.click()
      await edit.click()
      const save = page.getByRole('button', { name: 'Save changes' })
      await expect(save).toBeDisabled()
      const enabled = page.getByRole('checkbox', { name: 'Enabled' })
      await enabled.click()
      await expect(save).toBeEnabled()
      await enabled.click()
      await expect(save).toBeDisabled()
      await page.keyboard.press('Escape')
      await expect(page.getByRole('dialog')).toHaveCount(0)
      await page.goBack()
      await check('Species catalog', '/species/catalog')
      await page.goForward()
      await expect(edit).toBeVisible()
    }
  }
  await select('Scans')
  await select('Usage & Budget')
  await expect(page.getByRole('heading', { name: 'Today’s ledger' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Budget settings' })).toHaveCount(0)
  await page.route(
    '**/v1/admin/settings',
    (route) => route.fulfill({ status: 503, json: { code: 'unavailable' } }),
    { times: 2 },
  )
  await page.locator('header').getByRole('button', { name: 'Usage & Budget' }).click()
  await expect(page.getByRole('main').getByRole('alert')).toContainText('Unable to load budgets')
  const failed = page.waitForResponse(
    (r) => r.url().endsWith('/v1/admin/settings') && r.status() === 503,
  )
  await select('Settings')
  await failed
  await page.getByRole('button', { name: 'Retry' }).click()
  await expect(page.getByRole('heading', { name: 'Player scan budget', exact: true })).toBeVisible()
  await select('Activity Logs')
  await select('Dashboard')
  const user = page.getByRole('button', { name: new RegExp(account) })
  await user.click()
  const language = page.getByRole('button', { name: 'Language' })
  await language.click()
  await expect(page.getByRole('button', { name: 'English' })).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('Escape')
  await expect(language).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(user).toBeFocused()
  await user.click()
  await page.locator('header').click()
  await expect(page.getByRole('button', { name: 'Sign out' })).toHaveCount(0)
  await page.setViewportSize({ width: 390, height: 800 })
  const openMenu = page.getByRole('button', { name: 'Open menu' })
  await openMenu.click()
  await page.getByRole('dialog').getByRole('button', { name: 'Users', exact: true }).click()
  await expect(page).toHaveURL('/users')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.keyboard.press('Control+k')
  const menuSearch = page.getByRole('searchbox', { name: 'Search menus' })
  await expect(menuSearch).toBeFocused()
  await menuSearch.fill('物种分类')
  await menuSearch.press('Enter')
  await expect(page).toHaveURL('/species/categories')
  await expect(page.getByRole('button', { name: 'New category' })).toBeInViewport()
  await page.setViewportSize({ width: 1440, height: 960 })
  await expect(nav.getByRole('link', { name: 'Categories' })).toHaveAttribute('aria-current', 'page')
})
