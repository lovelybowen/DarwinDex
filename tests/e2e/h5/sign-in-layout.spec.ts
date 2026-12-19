import { expect, test, type Page } from '@playwright/test'
import { checkEntry } from '../../helpers/entry'

test('handheld sign-in keeps the stage and mail key visible while the form scrolls', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 884 })
  await page.goto('/')
  const header = page.locator('header')
  await expect(header).toHaveText('SIGN IN')
  await expect(header.getByRole('img', { name: 'Available' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Start exploring' })).toBeVisible()
  const hero = page.getByRole('img', { name: 'Orange cat in a forest' })
  await expect(hero).toHaveJSProperty('complete', true)
  expect(await hero.evaluate((el) => (el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0)
  const send = page.getByRole('button', { name: 'Email me a code' })
  await page.getByLabel('Email address').fill('invalid')
  await page.getByRole('checkbox').check()
  await expect(send).toBeDisabled()
  await expect(page.getByText('Enter a valid email address.')).toBeVisible()
  await page.getByLabel('Email address').fill('scout@example.test')
  await expect(send).toBeEnabled()
  for (const [width, height] of [
    [390, 884],
    [393, 852],
    [320, 568],
    [452, 800],
    [640, 320],
    [844, 390],
  ] as const) {
    await page.setViewportSize({ width, height })
    await page.evaluate(() => {
      document.documentElement.style.fontSize = innerWidth === 320 ? '125%' : ''
    })
    await page.getByRole('link', { name: 'Terms of Use' }).scrollIntoViewIfNeeded()
    await expect(header).toBeInViewport({ ratio: 1 })
    await expect(send).toBeInViewport({ ratio: 1 })
    const bounds = await send.boundingBox()
    if (width < height) expect(bounds!.y + bounds!.height).toBeGreaterThanOrEqual(height - 36)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
  }
})

test('both agreements open over the live form and restore the triggering link', async ({ page }) => {
  await page.goto('/')
  const email = page.getByLabel('Email address')
  await email.fill('reader@example.test')
  await page.getByRole('checkbox').check()
  for (const title of ['Privacy Policy', 'Terms of Use']) {
    const link = page.getByRole('link', { name: title })
    await link.click()
    const dialog = page.getByRole('dialog', { name: title })
    await expect(dialog).toBeVisible()
    await expect(dialog.getByRole('heading')).toHaveCount(title === 'Privacy Policy' ? 5 : 6)
    await expect(dialog.getByRole('button', { name: 'Back to sign in' })).toBeInViewport()
    await dialog.getByRole('button', { name: 'More details' }).click()
    await expect(dialog).toContainText(
      title === 'Privacy Policy' ? 'coordinates' : 'Discarding does not refund',
    )
    if (title === 'Privacy Policy') await page.keyboard.press('Escape')
    else await dialog.getByRole('button', { name: 'Back to sign in' }).click()
    await expect(link).toBeFocused()
    await expect(email).toHaveValue('reader@example.test')
    await expect(page.getByRole('checkbox')).toBeChecked()
  }
})

async function openInbox(page: Page, code: 'expired_code' | 'disabled' | 'registration_closed') {
  await page.route('**/auth/challenges', (route) =>
    route.fulfill({ json: { challengeId: 'test-code', resendAfter: 60, expiresIn: 600 } }),
  )
  await page.route('**/auth/sessions', (route) =>
    route.fulfill({ status: code === 'expired_code' ? 422 : 403, json: { code } }),
  )
  await page.goto('/')
  await page.getByLabel('Email address').fill('sam@example.com')
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: 'Email me a code' }).click()
}

test('the inbox shows six positions and expiry switches the primary action to resend', async ({
  page,
}) => {
  await openInbox(page, 'expired_code')
  await expect(page.locator('header')).toHaveText('VERIFY EMAIL')
  await expect(page.getByText('Check your inbox')).toBeVisible()
  const field = page.getByLabel('Email code')
  await field.fill('1234')
  const verify = page.getByRole('button', { name: 'VERIFY EMAIL' })
  await expect(verify).toBeDisabled()
  await expect(page.getByText('You can request a new code', { exact: false })).toBeVisible()
  await field.fill('123456')
  await verify.click()
  await expect(page.getByText('Code expired. Request a new one.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'RESEND CODE' })).toBeDisabled()
  await expect(page.getByRole('img', { name: 'Available' })).toBeVisible()
  await page.getByText('Change email').click()
  await expect(page.getByLabel('Email address')).toHaveValue('sam@example.com')
})

for (const [code, title, indicator] of [
  ['registration_closed', 'Registration paused', 'Available'],
  ['disabled', 'Account disabled', 'Interrupted'],
] as const) {
  test(title + ' has its own status, indicator and actions', async ({ page }) => {
    await openInbox(page, code)
    await page.getByLabel('Email code').fill('123456')
    await page.getByRole('button', { name: 'VERIFY EMAIL' }).click()
    await expect(page.getByRole('heading', { name: title })).toBeVisible()
    await expect(page.getByRole('img', { name: indicator })).toBeVisible()
    if (code === 'disabled') {
      await expect(page.getByText('sam@example.com')).toHaveCount(0)
      await page.getByRole('button', { name: 'BACK TO SIGN IN' }).click()
      await expect(page.getByRole('checkbox')).not.toBeChecked()
    } else {
      await page.getByLabel('Account email').fill('other@example.test')
      await expect(page.getByRole('button', { name: 'SEND CODE' })).toBeEnabled()
    }
  })
}

test('a failed send stays interrupted until a retry succeeds', async ({ page }) => {
  let release!: () => void
  const pending = new Promise<void>((resolve) => {
    release = resolve
  })
  let first = true
  await page.route('**/auth/challenges', async (route) => {
    if (first) {
      first = false
      return route.fulfill({ status: 503, json: { code: 'unavailable' } })
    }
    await pending
    await route.fulfill({ json: { challengeId: 'c', resendAfter: 60, expiresIn: 600 } })
  })
  await page.goto('/')
  await page.getByLabel('Email address').fill('retry@example.test')
  await page.getByRole('checkbox').check()
  const send = page.getByRole('button', { name: 'Email me a code' })
  await send.click()
  const interrupted = page.getByRole('img', { name: 'Interrupted' })
  await expect(interrupted).toBeVisible()
  await send.click()
  try {
    await expect(send).toBeDisabled()
    await expect(interrupted).toBeVisible()
  } finally {
    release()
  }
  await expect(page.getByRole('heading', { name: 'Check your inbox' })).toBeVisible()
  await expect(page.getByRole('img', { name: 'Available' })).toBeVisible()
})

test('short keyboard viewport keeps the focused field, action and dialog return reachable', async ({
  page,
}) => {
  await page.setViewportSize({ width: 393, height: 364 })
  await page.goto('/')
  await expect(page.locator('meta[name=viewport]')).toHaveAttribute(
    'content',
    /interactive-widget=resizes-content/,
  )
  const email = page.getByLabel('Email address')
  await email.fill('sam@example.com')
  await expect(email).toBeInViewport({ ratio: 1 })
  await expect(page.getByRole('button', { name: 'EMAIL ME A CODE' })).toBeInViewport({ ratio: 1 })
  await page.getByRole('link', { name: 'Privacy Policy' }).click()
  await expect(page.getByRole('button', { name: 'Back to sign in' })).toBeInViewport({ ratio: 1 })
})

test('a delivery failure does not hide the code expiry or prevent a later retry', async ({ page }) => {
  await page.route('**/auth/challenges', (route) =>
    route.fulfill({ json: { challengeId: 'expired', resendAfter: 0, expiresIn: 0 } }),
  )
  await page.goto('/')
  await page.getByLabel('Email address').fill('sam@example.com')
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: 'Email me a code' }).click()
  await page.route('**/auth/challenges', (route) =>
    route.fulfill({ status: 503, json: { code: 'unavailable' } }),
  )
  const resend = page.getByRole('button', { name: 'RESEND CODE' })
  await resend.click()
  await expect(page.getByText(/Service unavailable/)).toContainText('Code expired.')
  await expect(resend).toBeEnabled()
})

for (const locale of ['en-US', 'zh-CN']) {
  test.describe('H101 ' + locale, () => {
    test.use({ locale, hasTouch: true })
    test('public entry translation and layout', async ({ page }, info) => {
      await checkEntry(page, info, 'H101', locale === 'zh-CN')
    })
  })
}
