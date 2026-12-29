import { expect, test } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { adminCode, playerCode } from '../../helpers/mail'

test.use({ baseURL: 'http://127.0.0.1:3048', viewport: { width: 1440, height: 960 } })
test('A108 filters player submissions, enlarges five images and loses access after expiry or revocation', async ({
  page,
}) => {
  const { localSql, sample } = await import('../../fixtures/services')
  const email = randomUUID() + '@example.test'
  localSql(
    "insert into public.player_admissions values(:'email'); insert into public.admin_grants(email) values(:'email')",
    { email },
  )
  const base = process.env.NEXT_PUBLIC_API_URL + '/v1/player/'
  const auth = { email, language: 'en', agreed: true }
  const challenge = await page.request.post(base + 'auth/challenges', { data: auth })
  expect(challenge.status()).toBe(200)
  const { challengeId } = await challenge.json()
  const login = await page.request.post(base + 'auth/sessions', {
    data: { email, agreed: true, challengeId, code: await playerCode(email) },
  })
  expect(login.status()).toBe(200)
  const { player } = await login.json()
  const submit = async (path: string, data: object) => {
    const response = await page.request.post(base + path, {
      data,
      headers: { 'x-player-id': player.id },
    })
    expect(response.status()).toBe(200)
    return response.json()
  }
  const jpeg = (await sample()).photo.toString('base64')
  const attachments = await Promise.all(
    Array.from({ length: 5 }, async () => (await submit('feedback-attachments', { jpeg })).id),
  )
  await submit('feedback', { requestId: randomUUID(), message: 'Five images', attachments })
  await page.goto('/')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await page.getByLabel('Email', { exact: true }).fill(email)
  await button('Send code').click()
  await expect(page.getByLabel('Email code')).toBeVisible()
  await page.getByLabel('Email code').fill(await adminCode(email))
  await button('Feedback').click()
  await page.getByRole('searchbox').fill(player.id)
  await expect(page.getByText('Five images').last()).toBeVisible()
  const range = page.getByRole('combobox')
  await range.selectOption('custom')
  await page.getByLabel('From · UTC').fill('2020-01-01')
  await page.getByLabel('Through · UTC').fill('2020-01-01')
  await expect(page.getByText('No feedback found.')).toBeVisible()
  await button('Reset filters').click()
  await expect(range).toHaveValue('7')
  await expect(page.getByRole('searchbox')).toHaveValue('')
  await page.getByRole('searchbox').fill(player.id)
  const view = page
    .getByRole('row')
    .filter({ hasText: 'Five images' })
    .getByRole('button', { name: 'View' })
  await view.click()
  const dialog = page.getByRole('dialog')
  for (let n = 1; n <= 5; n++) {
    const open = button('Attachment ' + n + ' of 5')
    await open.click()
    await expect(dialog.getByRole('img')).toHaveJSProperty('naturalWidth', 48)
    await expect(button('Close')).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(open).toBeFocused()
  }
  await page.setViewportSize({ width: 800, height: 420 })
  await page.addStyleTag({ content: 'html{font-size:125%}' })
  const first = button('Attachment 1 of 5')
  const thumbnail = await first.getByRole('img').boundingBox()
  await first.click()
  const enlarged = await dialog.getByRole('img').boundingBox()
  expect(enlarged!.width).toBeGreaterThan(thumbnail!.width)
  expect(enlarged!.height).toBeGreaterThan(thumbnail!.height)
  await button('Close').click()
  await expect(first).toBeFocused()
  const url = await button('Attachment 1 of 5').getByRole('img').getAttribute('src')
  const read = () => page.request.get(url!, { headers: { origin: process.env.ADMIN_ORIGIN! } })
  expect((await read()).status()).toBe(200)
  localSql("update public.feedback_attachments set expires_at=now() where player_id=:'id'", {
    id: player.id,
  })
  expect((await read()).status()).toBe(404)
  await expect(button('Older feedback')).toHaveCount(0)
  await button('Back to feedback').click()
  await range.selectOption('365')
  await view.click()
  await expect(page.getByText(/expired after 90 days/)).toBeVisible()
  await expect(page.getByText('Five images')).toBeVisible()
  await expect(page.locator('img')).toHaveCount(0)
  await button('Back to feedback').click()
  localSql("delete from public.admin_grants where email=:'email'", { email })
  await expect(page.getByText('Access no longer available')).toBeVisible()
  await expect(page.getByText('Five images')).toHaveCount(0)
  expect((await read()).status()).toBe(401)
})
