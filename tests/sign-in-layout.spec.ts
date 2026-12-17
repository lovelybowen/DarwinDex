import { expect, test } from '@playwright/test'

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
    if (title === 'Privacy Policy') await page.keyboard.press('Escape')
    else await dialog.getByRole('button').click()
    await expect(link).toBeFocused()
    await expect(email).toHaveValue('reader@example.test')
    await expect(page.getByRole('checkbox')).toBeChecked()
  }
})

test('the inbox shows six positions and expiry switches the primary action to resend', async ({
  page,
}) => {
  await page.route('**/auth/challenges', (route) =>
    route.fulfill({ json: { challengeId: 'a', resendAfter: 60, expiresIn: 600 } }),
  )
  await page.route('**/auth/sessions', (route) =>
    route.fulfill({ status: 422, json: { code: 'expired_code' } }),
  )
  await page.goto('/')
  await page.getByLabel('Email address').fill('sam@example.com')
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: 'Email me a code' }).click()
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
    await page.route('**/auth/challenges', (route) =>
      route.fulfill({ json: { challengeId: 'b', resendAfter: 60, expiresIn: 600 } }),
    )
    await page.route('**/auth/sessions', (route) => route.fulfill({ status: 403, json: { code } }))
    await page.goto('/')
    await page.getByLabel('Email address').fill('sam@example.com')
    await page.getByRole('checkbox').check()
    await page.getByRole('button', { name: 'Email me a code' }).click()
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
