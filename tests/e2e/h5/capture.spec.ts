import { expect, test, type Page } from '@playwright/test'
import sharp from 'sharp'

async function sample() {
  const fixtures = await import('../../fixtures/services')
  return fixtures.sample()
}

test('retake stays local, confirmation uploads only the second image and refresh restores the receipt', async ({
  page,
}) => {
  let registrations = 0
  const uploads: Buffer[] = []
  await qualify(page, () => registrations++)
  page.on('request', (req) => {
    if (req.method() === 'PUT') uploads.push(req.postDataBuffer()!)
  })
  await page.goto('/guest')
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
  await expect(page.getByRole('listitem')).toContainText('观察 #')
  expect(registrations).toBe(1)
  expect(uploads).toHaveLength(1)
  const sent = await sharp(uploads[0]).metadata()
  expect(sent.width).toBe(64)
  expect(sent.exif).toBeUndefined()
  const item = page.getByRole('listitem')
  const saved = await item.locator('strong').innerText()
  const received = await item.locator('time').getAttribute('datetime')
  await page.reload()
  await page.getByRole('button', { name: '私有日志' }).click()
  await expect(item).toContainText(saved)
  await expect(item.locator('time')).toHaveAttribute('datetime', received!)
  await page.getByRole('button', { name: 'EN' }).click()
  await expect(item).toContainText('Observation #')
  expect(registrations).toBe(1)
})

async function compareGuest(page: Page, name: string) {
  await expect(page).toHaveScreenshot(name + '.png', { fullPage: true, maxDiffPixelRatio: 0.002 })
  test.info().annotations.push({ type: 'guest-snapshot', description: name })
}

test('capture fits narrow screens in both languages at enlarged text size', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 })
  await page.goto('/guest')
  await page.addStyleTag({ content: 'html { font-size: 125% }' })
  for (const language of ['zh', 'en']) {
    if (language === 'en') await page.getByRole('button', { name: 'EN' }).click()
    await page.evaluate(() => document.fonts.ready)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
    await compareGuest(page, 'capture-' + language)
  }
})

async function qualify(page: Page, registered: () => void) {
  const { admin } = await import('../../fixtures/services')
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
  await page.goto('/guest')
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

test('confirmation reveals the name before automatic D artwork, recoverable from journal and guide', async ({
  page,
}) => {
  await qualify(page, () => {})
  await page.goto('/guest')
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'cat.jpg', mimeType: 'image/jpeg', buffer: (await sample()).photo })
  const start = Date.now()
  await page.getByRole('button', { name: '确认提交' }).click()
  await expect(page.getByText('Felis catus')).toBeVisible({ timeout: 10000 })
  const named = Date.now()
  const art = page.getByRole('img', { name: '家猫个体插画' })
  await expect(art).toHaveCount(0)
  await expect(art).toBeVisible({ timeout: 10000 })
  console.log('Synthetic cat, confirm to name / name to art (ms)', named - start, Date.now() - named)
  const title = page.getByRole('heading', { name: '家猫' })
  await expect(title).toBeVisible()
  await expect(page.getByRole('button', { name: '再拍一只' })).toBeVisible()
  for (const entry of ['私有日志', '图鉴']) {
    await page.reload()
    await page.getByRole('button', { name: entry }).click()
    await expect(page.getByRole('listitem')).toHaveCount(1)
    await page.getByRole('button', { name: /查看个体卡/ }).click()
    await expect(art).toBeVisible()
  }
  await page.setViewportSize({ width: 320, height: 740 })
  await page.addStyleTag({ content: 'html { font-size: 125% }' })
  for (const label of ['家猫', 'Domestic Cat']) {
    if (label === 'Domestic Cat') await page.getByRole('button', { name: 'EN', exact: true }).click()
    await expect(page.getByRole('heading', { name: label })).toBeVisible()
    await expect(page.getByText('Felis catus')).toBeVisible()
    const date = page.locator('time')
    await expect(date).toHaveText(/\d{2,4}\/\d{2}\/\d{2,4}/)
    // Keep the date box and glyphs in the snapshot without depending on today's date.
    await date.evaluate(
      (node, fixed) => {
        node.textContent = fixed
      },
      label === '家猫' ? '2026/12/12' : '12/12/2026',
    )
    await compareGuest(page, label === '家猫' ? 'card-zh' : 'card-en')
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
  }
})

test('finishing the previous card during a second preview only updates the journal', async ({
  page,
}) => {
  await qualify(page, () => {})
  await page.goto('/guest')
  const file = { name: 'cat.jpg', mimeType: 'image/jpeg', buffer: (await sample()).photo }
  await page.locator('input[type=file]').setInputFiles(file)
  const progress = page.waitForResponse(
    (res) => res.url().includes('/v1/discoveries/') && res.request().method() === 'GET',
  )
  await page.getByRole('button', { name: '确认提交' }).click()
  expect((await (await progress).json()).stage).not.toBe('ready')
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: '再拍一只' }).click()
  await (await chooser).setFiles(file)
  const preview = page.getByRole('img', { name: '照片预览' })
  await expect(preview).toBeVisible()
  const log = page.getByRole('button', { name: /私有日志/ })
  await expect(log).toBeVisible()
  await expect(log).toContainText('有新卡', { timeout: 12000 })
  await expect(preview).toBeVisible()
  await expect(page.getByText('Felis catus')).toHaveCount(0)
  await log.click()
  await expect(page.getByRole('listitem')).toHaveCount(1)
  await expect(page.getByText('个体卡已完成')).toBeVisible()
  await page.getByRole('button', { name: '返回' }).click()
  await expect(preview).toBeVisible()
  await expect(log).not.toContainText('有新卡')
})

test('journal updates in place and failed artwork loads do not restart progress', async ({ page }) => {
  await qualify(page, () => {})
  await page.goto('/guest')
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'cat.jpg', mimeType: 'image/jpeg', buffer: (await sample()).photo })
  await page.getByRole('button', { name: '确认提交' }).click()
  await page.getByRole('button', { name: '私有日志' }).click()
  await expect(page.getByText('个体卡已完成')).toBeVisible({ timeout: 12000 })
  await page.route('**/illustration', (route) => route.abort(), { times: 1 })
  await page.getByRole('button', { name: '查看个体卡' }).click()
  await expect(page.getByText('个体卡已完成')).toBeVisible()
  await expect(page.getByText('插画加载失败，正在重试。')).toBeVisible()
  await expect(page.getByRole('img', { name: '家猫个体插画' })).toBeVisible()
})
