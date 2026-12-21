import { expect, type Page } from '@playwright/test'

export async function openSpeciesMenu(page: Page, name = 'Species catalog') {
  const nav = page.locator('aside')
  const parent = nav.getByRole('button', { name: 'Species', exact: true })
  await expect(parent).toBeVisible()
  if ((await parent.getAttribute('aria-expanded')) !== 'true') await parent.click()
  await nav.getByRole('link', { name, exact: true }).click()
}
