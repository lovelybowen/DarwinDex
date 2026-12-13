import { expect, test, type Page } from '@playwright/test'
import sharp from 'sharp'
import { admin, sample } from './fixtures'

test('retake stays local, confirmation uploads only the second image and refresh restores the receipt', async ({
  page,
}) => {
  let registrations = 0
  const uploads: Buffer[] = []
  await qualify(page, () => registrations++)
  page.on('request', (req) => {
    if (req.method() === 'PUT') uploads.push(req.postDataBuffer()!)
  })
  await page.goto('/')
  const camera = page.locator('input[type=file]')
  const shot = { name: 'synthetic.jpg', mimeType: 'image/jpeg', buffer: (await sample()).photo }
  await camera.setInputFiles(shot)
  await expect(page.getByText('照片预览 · 未提交')).toBeVisible()
  await page.getByRole('button', { name: '重拍' }).click()
  const second = await sharp(shot.buffer)
    .resize(64, 40)
    .withExif({ IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '1/1 2/1 3/1' } })
    .jpeg()
    .toBuffer()
  expect((await sharp(second).metadata()).exif).toBeDefined()
  await camera.setInputFiles({ ...shot, buffer: second })
  await expect(page.getByRole('button', { name: '确认提交' })).toBeVisible()
  expect(registrations).toBe(0)
  expect(uploads).toHaveLength(0)
  await page.getByRole('button', { name: '确认提交' }).click()
  await expect(page.getByText('排队中')).toBeVisible()
  expect(registrations).toBe(1)
  expect(uploads).toHaveLength(1)
  const sent = await sharp(uploads[0]).metadata()
  expect(sent.width).toBe(64)
  expect(sent.exif).toBeUndefined()
  const item = page.getByRole('listitem')
  const saved = await item.innerText()
  await page.reload()
  await page.getByRole('button', { name: '私有日志' }).click()
  await expect(item).toHaveText(saved, { useInnerText: true })
  await page.getByRole('button', { name: 'EN' }).click()
  await expect(page.getByText('Queued')).toBeVisible()
  expect(registrations).toBe(1)
})

test('capture fits narrow screens in both languages at enlarged text size', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 })
  await page.goto('/')
  await page.addStyleTag({ content: 'html { font-size: 125% }' })
  for (const language of ['zh', 'en']) {
    if (language === 'en') await page.getByRole('button', { name: 'EN' }).click()
    await page.evaluate(() => document.fonts.ready)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
    await expect(page).toHaveScreenshot('capture-' + language + '.png', {
      fullPage: true,
      maxDiffPixelRatio: 0.002,
    })
  }
})

async function qualify(page: Page, registered: () => void) {
  await page.route('**/auth/v1/signup', async (route) => {
    registered()
    const response = await route.fetch()
    const { user } = await response.json()
    await admin.from('eligible_guests').insert({ owner_id: user.id }).throwOnError()
    await route.fulfill({ response })
  })
}

test('a lost receipt is not described as unsent and a retry reuses the observation', async ({
  page,
}) => {
  await qualify(page, () => {})
  let original = ''
  await page.route('**/v1/observations', async (route) => {
    if (route.request().method() === 'POST' && !original) {
      const saved = await route.fetch()
      expect(saved.status()).toBe(200)
      original = (await saved.json()).id
      return route.abort()
    }
    await route.continue()
  })
  await page.goto('/')
  await page.locator('input[type=file]').setInputFiles({
    name: 'test.jpg',
    mimeType: 'image/jpeg',
    buffer: (await sample()).photo,
  })
  await page.getByRole('button', { name: '确认提交' }).click()
  await expect(page.getByText('保存待确认')).toBeVisible()
  await expect(page.getByText(/未提交/)).toHaveCount(0)
  await page.getByRole('button', { name: '重试' }).click()
  await expect(page.getByRole('listitem')).toHaveCount(1)
  await expect(page.getByRole('listitem')).toContainText(original.slice(0, 8))
})
