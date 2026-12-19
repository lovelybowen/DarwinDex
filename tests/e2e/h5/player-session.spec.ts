import { balance, defaultProfile, summary } from '../../fixtures/growth'
import { expect, test, type Page } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { playerCode } from '../../helpers/mail'

const session = '**/v1/player/session'
const first = { id: 'one', nickname: 'Scout', email: 'one@example.test', timeZone: 'Asia/Tokyo' }
const second = { ...first, id: 'two', email: 'two@example.test' }
const pending = 'submission.one.browser'

function gate() {
  let resolve!: () => void
  const promise = new Promise<void>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

async function profile(page: Page) {
  await page.route('**/v1/player/scan-balance', (r) => r.fulfill({ json: balance }))
  await page.route(session, (route) => route.fulfill({ json: { player: first } }))
  await page.route('**/v1/player/profile', (r) => r.fulfill({ json: defaultProfile }))
  await page.route('**/v1/player/growth', (r) => r.fulfill({ json: summary }))
  await page.route('**/v1/player/scanner?*', (route) =>
    route.fulfill({ json: { allowance: 5, remaining: 5, restriction: null, active: null } }),
  )
  await page.goto('/')
  await page.getByRole('button', { name: 'PROFILE', exact: true }).click()
  await expect(page.getByText(first.email)).toBeVisible()
  await page.evaluate((key) => {
    sessionStorage.setItem(key, 'old receipt')
    sessionStorage.setItem('unrelated', 'keep')
  }, pending)
}

async function visibility(page: Page, hidden: boolean) {
  await page.evaluate((hidden) => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: hidden })
    document.dispatchEvent(new Event('visibilitychange'))
  }, hidden)
}

test('foreground checks hide private details and discard an invalid session and its hints', async ({
  page,
}) => {
  await profile(page)
  await visibility(page, true)
  await expect(page.getByText(first.email)).toHaveCount(0)
  await page.route(session, (route) => route.fulfill({ status: 401, json: { code: 'unauthorized' } }))
  await visibility(page, false)
  await expect(page.getByLabel('Email address')).toBeEnabled()
  expect(await page.evaluate(() => Object.keys(sessionStorage))).toEqual(['unrelated'])
})

test('a late session reply cannot replace the next account', async ({ page }) => {
  await profile(page)
  const started = gate()
  const release = gate()
  const finished = gate()
  await page.route(
    session,
    async (route) => {
      started.resolve()
      await release.promise
      await route.fulfill({ json: { player: first } })
      finished.resolve()
    },
    { times: 1 },
  )
  await visibility(page, true)
  await visibility(page, false)
  await started.promise
  await page.route(session, (route) => route.fulfill({ json: { player: second } }))
  await page.evaluate(() => new BroadcastChannel('player-session').postMessage('changed'))
  await page.getByRole('button', { name: 'PROFILE', exact: true }).click()
  await expect(page.getByText(second.email)).toBeVisible()
  release.resolve()
  await finished.promise
  await expect(page.getByText(first.email)).toHaveCount(0)
  await expect(page.getByText(second.email)).toBeVisible()
  expect(await page.evaluate(() => Object.keys(sessionStorage))).toEqual(['unrelated'])
})

test('the local deadline conceals an idle profile without extending it by polling', async ({ page }) => {
  await page.clock.install()
  await profile(page)
  const now = await page.evaluate(() => Date.now())
  const day = 86400000
  await page.route(
    session,
    (route) =>
      route.fulfill({ json: { player: first, expiresAt: new Date(now + 30 * day).toISOString() } }),
    { times: 1 },
  )
  await visibility(page, true)
  await visibility(page, false)
  await expect(page.getByText(first.email)).toBeVisible()
  let reads = 0
  page.on('request', (req) => {
    if (req.url().endsWith('/v1/player/session')) reads++
  })
  await page.clock.fastForward(20 * day)
  await page.clock.fastForward(5 * day)
  await expect(page.getByText(first.email)).toBeVisible()
  await page.clock.fastForward(5 * day)
  await expect(page.getByLabel('Email address')).toBeEnabled()
  expect(reads).toBe(0)
  await expect(page.getByText(first.email)).toHaveCount(0)
})

test('without BroadcastChannel, signing out and changing account clears both tabs', async ({
  page,
  context,
}) => {
  await context.addInitScript(() => {
    Reflect.deleteProperty(window, 'BroadcastChannel')
  })
  const other = await context.newPage()
  const { localSql } = await import('../../fixtures/services')
  async function login() {
    const email = randomUUID() + '@example.test'
    localSql("insert into public.player_admissions(email) values (:'email')", { email })
    await page.getByLabel('Email address').fill(email)
    await page.getByRole('checkbox').check()
    await page.getByRole('button', { name: 'Email me a code' }).click()
    await expect(page.getByLabel('Email code')).toBeVisible()
    await page.getByLabel('Email code').fill(await playerCode(email))
    await page.getByRole('button', { name: 'VERIFY EMAIL' }).click()
    return email
  }
  await page.goto('/')
  const email = await login()
  await page.getByRole('button', { name: 'PROFILE', exact: true }).click()
  await other.goto('/')
  await other.getByRole('button', { name: 'PROFILE', exact: true }).click()
  for (const tab of [page, other]) {
    await expect(tab.getByText(email)).toBeVisible()
    await tab.evaluate((key) => sessionStorage.setItem(key, 'old receipt'), pending)
  }
  await page.getByRole('button', { name: 'Sign out' }).click()
  for (const tab of [page, other]) {
    await expect(tab.getByLabel('Email address')).toBeEnabled()
    await expect(tab.getByLabel('Email address')).toHaveValue('')
    expect(await tab.evaluate(() => sessionStorage.length)).toBe(0)
  }
  const next = await login()
  for (const tab of [page, other]) {
    await tab.getByRole('button', { name: 'PROFILE', exact: true }).click()
    await expect(tab.getByText(next)).toBeVisible()
    await expect(tab.getByText(email)).toHaveCount(0)
  }
})

test('two tabs cannot race to set the shared sign-in cookie', async ({ page, context }) => {
  const other = await context.newPage()
  const started = gate()
  const release = gate()
  let attempts = 0
  let signedIn = false
  await context.route('**/v1/player/profile', (r) => r.fulfill({ json: defaultProfile }))
  await context.route('**/v1/player/scan-balance', (r) => r.fulfill({ json: balance }))
  await context.route('**/v1/player/growth', (r) => r.fulfill({ json: summary }))
  await context.route(session, (route) =>
    route.fulfill(
      signedIn ? { json: { player: first } } : { status: 401, json: { code: 'unauthorized' } },
    ),
  )
  await context.route('**/auth/challenges', (route) =>
    route.fulfill({ json: { challengeId: 'test', resendAfter: 60, expiresIn: 600 } }),
  )
  await context.route('**/auth/sessions', async (route) => {
    attempts++
    started.resolve()
    await release.promise
    signedIn = true
    await route.fulfill({ json: { player: first } })
  })
  await context.route('**/v1/player/scanner?*', (route) =>
    route.fulfill({ json: { allowance: 5, remaining: 5, restriction: null, active: null } }),
  )
  for (const tab of [page, other]) {
    await tab.goto('/')
    await tab.getByLabel('Email address').fill(tab === page ? first.email : second.email)
    await tab.getByRole('checkbox').check()
    await tab.getByRole('button', { name: 'Email me a code' }).click()
    await tab.getByLabel('Email code').fill('123456')
  }
  await page.getByRole('button', { name: 'VERIFY EMAIL' }).click()
  await started.promise
  try {
    await other.getByRole('button', { name: 'VERIFY EMAIL' }).click()
    await expect(other.getByRole('main').getByRole('alert')).toBeVisible()
    expect(attempts).toBe(1)
  } finally {
    release.resolve()
  }
  for (const tab of [page, other]) {
    await tab.getByRole('button', { name: 'PROFILE', exact: true }).click()
    await expect(tab.getByText(first.email)).toBeVisible()
  }
})

test('a late sign-out cannot clear the next account’s pending submission', async ({ page }) => {
  await profile(page)
  const started = gate()
  const release = gate()
  const finished = gate()
  await page.route(session, async (route) => {
    if (route.request().method() !== 'DELETE') return route.fulfill({ json: { player: second } })
    started.resolve()
    await release.promise
    await route.fulfill({ status: 204 })
    finished.resolve()
  })
  await page.getByRole('button', { name: 'Sign out' }).click()
  await started.promise
  await page.evaluate(() => new BroadcastChannel('player-session').postMessage('changed'))
  await page.getByRole('button', { name: 'PROFILE', exact: true }).click()
  await expect(page.getByText(second.email)).toBeVisible()
  await page.evaluate(() => sessionStorage.setItem('submission.two.browser', 'new'))
  release.resolve()
  await finished.promise
  await expect(page.getByText(second.email)).toBeVisible()
  expect(await page.evaluate(() => sessionStorage.getItem('submission.two.browser'))).toBe('new')
})
