import { expect, test, type Page } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { adminCode } from '../../helpers/mail'
import { checkEntry } from '../../helpers/entry'

test.use({ baseURL: 'http://127.0.0.1:3048', viewport: { width: 1440, height: 960 } })
const email = 'admin@example.test'
const challenge = { challengeId: 'test', resendAfter: 0, expiresIn: 600 }

function gate() {
  let release!: () => void
  const pending = new Promise<void>((resolve) => {
    release = resolve
  })
  return { pending, release }
}

async function visibility(page: Page, hidden: boolean) {
  await page.evaluate((value) => {
    Object.defineProperty(document, 'hidden', { configurable: true, value })
    document.dispatchEvent(new Event('visibilitychange'))
  }, hidden)
}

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
  await page.getByLabel('Administrator email').fill(email)
  await page.getByRole('button', { name: 'Send code' }).click()
  await page.getByLabel('Email code').fill('123456')
  await page.getByRole('button', { name: 'Verify and sign in' }).click()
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
  await page.getByLabel('Administrator email').fill(email)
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
  await page.goto('/')
  await expect(page.getByText(email)).toBeVisible()
  await expect(page.getByLabel('Administrator email')).toBeVisible()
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
  await page.goto('/')
  const error = page.getByRole('main').getByRole('alert')
  const retry = page.getByRole('button', { name: 'Retry' })
  await expect(error).toContainText('Unable to check access')
  await retry.press('Enter')
  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(error).toContainText('Sign-out was not confirmed')
  await expect(page.getByText(email)).toHaveCount(0)
  await retry.press('Enter')
  await expect(page.getByLabel('Administrator email')).toHaveValue('')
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
    await page.getByLabel('Administrator email').fill(email)
    await button('Send code').click()
    const digits = page.getByLabel('Email code')
    await expect(digits).toBeVisible()
    await digits.fill(await adminCode(email))
    await digits.press('Enter')
  }
  await page.goto('/')
  await signIn()
  await button('Usage & Budget').click()
  await expect(button('Budget settings')).toBeVisible()
  await button('Sign out').click()
  await signIn()
  await button('Species').click()
  await page.getByLabel('Search catalog').fill('Felis catus')
  await button('Search').click()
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
