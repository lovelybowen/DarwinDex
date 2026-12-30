import { expect, test } from '@playwright/test'

test.use({ baseURL: 'http://127.0.0.1:3048', viewport: { width: 390, height: 800 } })

test.beforeEach(async ({ page }) => {
  const asOf = new Date().toISOString()
  const expiresAt = new Date(Date.now() + 60000).toISOString()
  await page.route('**/v1/admin/**', (route) => {
    const endpoint = new URL(route.request().url()).pathname.split('/').pop()
    const responses: Record<string, unknown> = {
      session: { email: 'admin@example.test', expiresAt },
      categories: { categories: [] },
      library: [],
      batches: { batches: [] },
      releases: { availability: [] },
      'rarity-suggestions': [],
      feedback: {
        asOf,
        total: 1,
        items: [
          {
            id: 'message-1',
            nickname: 'Scout',
            playerId: 'player-1',
            message: 'Sample feedback',
            createdAt: asOf,
            expiresAt,
            attachments: [],
            attachmentCount: 0,
          },
        ],
      },
    }
    return route.fulfill({ json: responses[endpoint!] ?? { items: [], first: 0, total: 0, asOf } })
  })
})

test('compact lists keep their location and reset only active filters', async ({ page }) => {
  for (const path of [
    'users',
    'scans',
    'feedback',
    'activity',
    'species/catalog',
    'species/categories',
  ]) {
    await page.goto('/' + path)
    const reset = page.getByRole('button', { name: 'Reset filters' })
    await expect(reset).toBeDisabled()
    const heading = await page.locator('[data-slot="page-title"]').innerText()
    await expect(page.locator('header')).toContainText(heading)
    const search = page.getByRole('searchbox').first()
    await search.fill('abc')
    await expect(reset).toBeEnabled()
    await reset.click()
    await expect(search).toHaveValue('')
    await expect(reset).toBeDisabled()
    await expect(page.getByRole('navigation', { name: 'Pagination' })).toBeVisible()
    expect(
      await page.locator('[data-workspace-scroll]').evaluate((e) => e.scrollWidth - e.clientWidth),
    ).toBeLessThanOrEqual(1)
  }
  await page.goto('/species/catalog')
  await page.getByRole('button', { name: 'Finders' }).click()
  await expect(page.getByRole('tooltip')).toBeInViewport({ ratio: 1 })
  await page.keyboard.press('Escape')
  await expect(page.getByRole('tooltip')).toBeHidden()
})

test('feedback navigation retains filters on back and forward', async ({ page }) => {
  await page.goto('/feedback')
  const search = page.getByRole('searchbox')
  await search.fill('Scout')
  const view = page.getByRole('button', { name: 'View', exact: true })
  await expect(view).toHaveAccessibleDescription(/Scout/)
  await view.click()
  const back = page.getByRole('button', { name: 'Back to feedback' })
  await expect(back).toBeVisible()
  await page.goBack()
  await expect(search).toHaveValue('Scout')
  await page.goForward()
  await back.click()
  await expect(search).toHaveValue('Scout')
})
