import { expect, test, type Page } from '@playwright/test'
import { checkEntry } from '../../helpers/entry'

test('the initial HTML follows the saved language before browser scripts run', async ({ page }) => {
  for (const [browser, preference, expected] of [
    ['en-US', '', 'en'],
    ['zh-CN', '', 'zh-CN'],
    ['en-US', 'zh', 'zh-CN'],
    ['zh-CN', 'en', 'en'],
  ] as const) {
    const response = await page.request.get('/', {
      headers: {
        'Accept-Language': browser,
        ...(preference && { Cookie: 'darwindex_language=' + preference }),
      },
    })
    const html = await response.text()
    expect(html).toContain('<html lang="' + expected + '"')
    expect(html).toContain(expected === 'en' ? 'Start exploring' : '开始探索')
    expect(html).not.toContain(expected === 'en' ? '开始探索' : 'Start exploring')
    expect(html).not.toContain('role="status"')
    expect(html).not.toMatch(/Please wait…|正在处理，请稍候。|For adults only\.|仅限成年人。/)
  }
})

test('handheld sign-in keeps the stage and mail key visible while the form scrolls', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 884 })
  await page.goto('/')
  await page.evaluate(() => document.fonts.ready)
  await expect(page.getByText('For adults only.')).toHaveCount(0)
  const agreement = page.locator('#consent-copy')
  await expect(agreement).toHaveText('I agree to the Privacy Policy and Terms of Use.')
  await expect(page.getByRole('link')).toHaveCount(2)
  const privacy = await agreement.getByRole('link', { name: 'Privacy Policy' }).boundingBox()
  const terms = await agreement.getByRole('link', { name: 'Terms of Use' }).boundingBox()
  const copy = (await agreement.boundingBox())!
  for (const link of [privacy!, terms!]) {
    expect(link.height).toBeGreaterThanOrEqual(44)
    expect(link.x).toBeGreaterThanOrEqual(copy.x)
    expect(link.x + link.width).toBeLessThanOrEqual(copy.x + copy.width)
  }
  // The English links can wrap to the next line while retaining separate touch targets.
  if (terms!.y === privacy!.y) expect(terms!.x).toBeGreaterThanOrEqual(privacy!.x + privacy!.width)
  else expect(terms!.y).toBeCloseTo(privacy!.y + privacy!.height)
  const header = page.locator('header')
  await expect(header.getByRole('heading', { name: 'Start exploring' })).toBeVisible()
  await expect(header.getByRole('img', { name: 'Available' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Start exploring' })).toHaveCount(1)
  const brand = page.getByRole('img', { name: 'DarwinDex' })
  await expect(brand).toBeVisible()
  const bar = await header.boundingBox()
  expect((await brand.boundingBox())!.y).toBeGreaterThanOrEqual(bar!.y + bar!.height)
  const hero = page.getByRole('img', { name: 'Woodland animals at sunrise' })
  await expect(hero).toHaveAttribute('src', '/forest-encounter.webp')
  await expect(hero).toHaveJSProperty('complete', true)
  expect(await hero.evaluate((el) => (el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0)
  const send = page.getByRole('button', { name: 'Email me a code' })
  const field = page.getByLabel('Email', { exact: true })
  const invalid = page.getByText('Enter a valid email address.')
  await field.fill('invalid')
  await expect(invalid).toBeHidden()
  await field.blur()
  await expect(invalid).toBeVisible()
  await page.getByRole('checkbox').check()
  await field.fill('invalid@host')
  await expect(invalid).toBeHidden()
  await field.press('Enter')
  await expect(invalid).toBeVisible()
  await field.fill('invalid')
  await send.click()
  await expect(invalid).toBeVisible()
  await page.getByLabel('Email', { exact: true }).fill('scout@example.test')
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
    await expect(header.locator('h1')).toHaveCSS('position', 'static')
    await expect(header).toHaveCSS('border-bottom-style', 'solid')
    await expect(send).toBeInViewport({ ratio: 1 })
    const bounds = await send.boundingBox()
    if (width < height) expect(bounds!.y + bounds!.height).toBeGreaterThanOrEqual(height - 36)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
  }
})

test('both agreements open over the live form and restore the triggering link', async ({ page }) => {
  await page.goto('/')
  const email = page.getByLabel('Email', { exact: true })
  await email.fill('reader@example.test')
  await page.getByText('I agree to the', { exact: true }).click()
  await expect(page.getByRole('checkbox')).toBeChecked()
  for (const title of ['Privacy Policy', 'Terms of Use']) {
    const link = page.getByRole('link', { name: title })
    await expect(link).toHaveCSS('text-decoration-line', 'none')
    await expect(link).toHaveCSS('-webkit-tap-highlight-color', 'rgba(0, 0, 0, 0)')
    await link.click()
    const dialog = page.getByRole('dialog', { name: title })
    await expect(dialog).toBeVisible()
    await expect(dialog).not.toContainText('DRAFT')
    await expect(dialog.getByRole('heading', { level: 2 })).toHaveCount(7)
    const close = dialog.getByRole('button', { name: 'Close' })
    await expect(close).toHaveText('Close')
    await expect(close).toBeInViewport({ ratio: 1 })
    const before = await close.boundingBox()
    const panel = await dialog.boundingBox()
    expect(before!.y).toBeGreaterThan(panel!.y + panel!.height / 2)
    await dialog.getByRole('heading', { level: 2 }).last().scrollIntoViewIfNeeded()
    expect(await close.boundingBox()).toEqual(before)
    await expect(dialog.getByRole('button')).toHaveCount(1)
    await expect(dialog).toContainText(
      title === 'Privacy Policy' ? 'coordinates' : 'Discarding does not refund',
    )
    if (title === 'Privacy Policy') await page.mouse.click(5, 5)
    else await close.click()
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
  await page.getByLabel('Email', { exact: true }).fill('sam@example.com')
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: 'Email me a code' }).click()
}

test('the inbox shows six positions and expiry switches the primary action to resend', async ({
  page,
}) => {
  await page.clock.install()
  await openInbox(page, 'expired_code')
  const first = page.getByLabel('Digit 1 of 6')
  const primary = page.locator('footer button')
  await expect(first).toBeFocused()
  await expect(page.getByRole('textbox')).toHaveCount(6)
  await page.keyboard.type('1234')
  await expect(primary).toBeDisabled()
  await page.clock.fastForward(601000)
  await expect(page.getByText('Code expired. Request a new one.')).toBeVisible()
  await expect(first).toBeDisabled()
  await expect(primary).toHaveText('Resend code')
  await expect(primary).toBeEnabled()
  await primary.click()
  await expect(first).toBeFocused()
  await expect(first).toHaveValue('')
  await expect(primary).toHaveText(/Resend in/)
  await expect(primary).toBeDisabled()
})

test('six digits advance focus and automatically verify before expiry', async ({ page }) => {
  await openInbox(page, 'expired_code')
  await expect(page.locator('header')).toHaveText('Start exploring')
  await expect(page.getByText('Code sent to')).toBeVisible()
  const field = page.getByLabel('Digit 1 of 6')
  await expect(field).toBeFocused()
  await expect(page.getByRole('textbox')).toHaveCount(6)
  await expect(page.getByRole('button', { name: 'VERIFY EMAIL' })).toHaveCount(0)
  await page.keyboard.type('1234')
  await expect(page.getByLabel('Digit 5 of 6')).toBeFocused()
  await page.keyboard.press('Backspace')
  await expect(page.getByLabel('Digit 4 of 6')).toBeFocused()
  await expect(page.getByLabel('Digit 4 of 6')).toHaveValue('')
  await expect(page.getByRole('button', { name: /Resend in/ })).toBeDisabled()
  await page.keyboard.type('456')
  await expect(page.getByText('Code expired. Request a new one.')).toBeVisible()
  await expect(page.getByRole('button', { name: /Resend in/ })).toBeDisabled()
  await expect(field).toBeDisabled()
  await expect(page.getByRole('img', { name: 'Available' })).toBeVisible()
  await page.getByText('Change email').click()
  await expect(page.getByLabel('Email', { exact: true })).toHaveValue('sam@example.com')
})

test('pasting a code submits once and a failed request requires an explicit retry', async ({ page }) => {
  await openInbox(page, 'expired_code')
  const attempts: string[] = []
  let release!: () => void
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route('**/auth/sessions', async (route) => {
    attempts.push(route.request().postDataJSON().code)
    await gate
    await route.fulfill({ status: 503, json: { code: 'unavailable' } })
  })
  await expect(page.getByLabel('Digit 1 of 6')).toBeFocused()
  await page.keyboard.type('45')
  const third = page.getByLabel('Digit 3 of 6')
  await expect(third).toBeFocused()
  await third.evaluate((el) => {
    const clipboardData = new DataTransfer()
    clipboardData.setData('text/plain', '012 345')
    el.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }))
  })
  try {
    await expect(page.locator('footer button')).toHaveText('Signing in…')
    await expect(third).toBeDisabled()
    await page.keyboard.press('Enter')
    await expect.poll(() => attempts).toEqual(['012345'])
  } finally {
    release()
  }
  await expect(page.getByRole('main').getByRole('alert')).toContainText('Service unavailable')
  await expect(page.getByLabel('Digit 1 of 6')).toHaveValue('0')
  await page.getByRole('button', { name: 'Retry sign-in' }).click()
  await expect.poll(() => attempts).toEqual(['012345', '012345'])
})

for (const [code, title, indicator] of [
  ['registration_closed', 'Registration paused', 'Available'],
  ['disabled', 'Account disabled', 'Interrupted'],
] as const) {
  test(title + ' has its own status, indicator and actions', async ({ page }) => {
    await openInbox(page, code)
    await page.getByLabel('Digit 1 of 6').fill('123456')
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

test('verification survives refresh and browser navigation without persisting digits or resending', async ({
  page,
}) => {
  let sent = 0
  page.on('request', (request) => {
    if (request.url().endsWith('/auth/challenges')) sent++
  })
  await openInbox(page, 'expired_code')
  const first = page.getByLabel('Digit 1 of 6')
  await expect(first).toBeFocused()
  await expect(page).toHaveURL('/login/verify-email')
  await page.setViewportSize({ width: 320, height: 568 })
  await page.addStyleTag({ content: 'html {font-size:125%}' })
  await expect(page.locator('#code-hint')).toBeInViewport({ ratio: 1 })
  await expect(first).toBeInViewport({ ratio: 1 })
  await page.setViewportSize({ width: 390, height: 346 })
  await expect(first).toBeInViewport({ ratio: 1 })
  await expect(page.locator('footer button')).toBeInViewport({ ratio: 1 })
  await page.keyboard.type('8271')
  const response = await page.reload()
  const html = await response!.text()
  expect(html).toContain('Code sent to')
  expect(html).not.toContain('id="address"')
  await expect(first).toBeFocused()
  await expect(first).toHaveValue('')
  await expect(page.getByText('sam@example.com')).toBeVisible()
  await expect(page.getByRole('button', { name: /Resend in/ })).toBeDisabled()
  await page.goBack()
  await expect(page.getByLabel('Email', { exact: true })).toHaveValue('sam@example.com')
  await page.goForward()
  await expect(first).toBeFocused()
  expect(sent).toBe(1)
  await page.evaluate(() => sessionStorage.clear())
  await page.reload()
  await expect(page).toHaveURL('/login')
  await expect(page.getByRole('checkbox')).not.toBeChecked()
  expect(sent).toBe(1)
})

test('changing email keeps the original code usable without another send', async ({ page }) => {
  const recipients: string[] = []
  page.on('request', (request) => {
    if (request.url().endsWith('/auth/challenges')) recipients.push(request.postDataJSON().email)
  })
  await openInbox(page, 'expired_code')
  const change = page.getByRole('button', { name: 'Change email' })
  await change.click()
  const email = page.getByLabel('Email', { exact: true })
  await email.fill('SAM@example.com')
  await page.locator('button[form=email]').click()
  await expect(page.getByLabel('Digit 1 of 6')).toBeFocused()
  expect(recipients).toEqual(['sam@example.com'])
  await change.click()
  await email.fill('other@example.test')
  await page.getByRole('button', { name: 'Email me a code' }).click()
  await expect(page.getByLabel('Digit 1 of 6')).toBeFocused()
  expect(recipients).toEqual(['sam@example.com', 'other@example.test'])
})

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
  await page.getByLabel('Email', { exact: true }).fill('retry@example.test')
  await page.getByRole('checkbox').check()
  const send = page.getByRole('button', { name: 'Email me a code' })
  await send.click()
  const interrupted = page.getByRole('img', { name: 'Interrupted' })
  await expect(interrupted).toBeVisible()
  const field = page.getByLabel('Email', { exact: true })
  const before = await field.boundingBox()
  await send.click()
  try {
    const sending = page.getByRole('button', { name: 'Sending…' })
    await expect(sending).toBeDisabled()
    expect(await field.boundingBox()).toEqual(before)
    await expect(interrupted).toBeVisible()
    await expect(sending.locator('svg')).toHaveCount(1)
    await expect(page.getByRole('main').getByRole('status')).toHaveCount(0)
  } finally {
    release()
  }
  await expect(page.getByRole('heading', { name: 'Code sent to' })).toBeVisible()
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
  const email = page.getByLabel('Email', { exact: true })
  await email.fill('sam@example.com')
  await expect(email).toBeInViewport({ ratio: 1 })
  await expect(page.getByRole('button', { name: 'EMAIL ME A CODE' })).toBeInViewport({ ratio: 1 })
  await page.getByRole('link', { name: 'Privacy Policy' }).click()
  await expect(page.getByRole('button', { name: 'Close' })).toBeInViewport({ ratio: 1 })
})

test('a delivery failure does not hide the code expiry or prevent a later retry', async ({ page }) => {
  await page.route('**/auth/challenges', (route) =>
    route.fulfill({ json: { challengeId: 'expired', resendAfter: 0, expiresIn: 0 } }),
  )
  await page.goto('/')
  await page.getByLabel('Email', { exact: true }).fill('sam@example.com')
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
