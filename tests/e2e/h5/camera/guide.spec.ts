import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'
import { mock, player } from '../../../fixtures/camera'
import { camera } from '../../../helpers/camera'

test('the guide waits for confirmation, switches languages, closes and reopens without another identification', mock, async ({
  page,
}) => {
  await camera(page, 'live')
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  const id = randomUUID()
  await page.route('**/v1/player/scanner?*', (r) =>
    r.fulfill({ json: { active: { id }, remaining: 4, restriction: null } }),
  )
  await page.route('**/' + id + '/photo?*', (r) => r.fulfill({ path: 'tests/fixtures/01D.png' }))
  let confirmed = false
  let reads = 0
  const writes: string[] = []
  page.on('request', (request) => {
    if (request.method() === 'POST') writes.push(request.url())
  })
  await page.route('**/observations/' + id + '?*', (r) => {
    reads++
    expect(r.request().headers()['x-player-id']).toBe(player.id)
    return r.fulfill({
      json: {
        id,
        stage: confirmed ? 'identified' : 'identifying',
        identification: confirmed
          ? {
              scientificName: 'Felis catus',
              commonName: { zh: '家猫', en: 'Domestic cat' },
              traits: [{ zh: '白胸毛', en: 'White bib' }],
              guide: { zh: '看见它的白胸毛了吗？', en: 'Can you spot the white bib on its chest?' },
            }
          : null,
      },
    })
  })
  await page.goto('/')
  await expect(page.getByText('38%')).toBeVisible()
  await expect(page.getByText('DR. LIN')).toHaveCount(0)
  confirmed = true
  await expect(page.getByText('Felis catus')).toBeVisible()
  const n = reads
  await page.getByText('Show all').click()
  const speech = page.getByRole('button', { name: /Felis catus/ })
  await expect(speech).toHaveJSProperty(
    'innerText',
    'It’s a domestic cat, Felis catus! Can you spot the white bib on its chest?',
  )
  await page.evaluate(() => {
    document.cookie = 'darwindex_language=zh; Path=/'
    window.dispatchEvent(new Event('focus'))
  })
  await expect(page.getByText('林博士')).toBeVisible()
  expect(await speech.innerText()).toBe('这是家猫，学名是Felis catus！看见它的白胸毛了吗？')
  await page.getByText('关闭', { exact: true }).click()
  await page.getByText('请林博士讲解').click()
  await expect(speech).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByText('请林博士讲解')).toBeFocused()
  expect(reads).toBe(n)
  await page.getByText('请林博士讲解').click()
  await speech.click()
  await expect(speech).toHaveJSProperty('innerText', '这是家猫，学名是Felis catus！看见它的白胸毛了吗？')
  await page.context().setOffline(true)
  const offlineAlert = page.getByRole('main').getByRole('alert')
  await expect(offlineAlert).toBeVisible()
  await expect(offlineAlert).toContainText('连接中断。恢复联网后会自动核对本次扫描，请勿重复提交。')
  await expect(page.getByText('83%')).toBeVisible()
  await page.context().setOffline(false)
  await expect(page.getByText('请林博士讲解')).toBeVisible()
  await expect(speech).toHaveCount(0)
  await page.reload()
  await expect(page.getByText('请林博士讲解')).toBeVisible()
  await expect(speech).toHaveCount(0)
  expect(writes).toEqual([])
})

test('a late identification cannot reveal the previous player’s guide after an account switch', mock, async ({
  page,
}) => {
  await camera(page, 'live')
  const id = randomUUID()
  const path = '**/observations/' + id + '?*'
  await page.route('**/v1/player/scanner?*', (r) =>
    r.fulfill({
      json: {
        active: r.request().headers()['x-player-id'] === player.id ? { id } : null,
        remaining: 4,
        allowance: 5,
        restriction: null,
      },
    }),
  )
  await page.route('**/' + id + '/photo?*', (r) => r.fulfill({ path: 'tests/fixtures/01D.png' }))
  let release!: () => void
  const pending = new Promise<void>((resolve) => {
    release = resolve
  })
  let delivered!: () => void
  const finished = new Promise<void>((resolve) => {
    delivered = resolve
  })
  await page.route(path, async (r) => {
    await pending
    await r.fulfill({
      json: {
        id,
        stage: 'identified',
        identification: {
          scientificName: 'Felis catus',
          commonName: { zh: '家猫', en: 'Domestic cat' },
          traits: [{ zh: '白胸毛', en: 'White bib' }],
          guide: { zh: '白胸毛', en: 'White bib' },
        },
      },
    })
    delivered()
  })
  const reading = page.waitForRequest(path)
  await page.goto('/')
  expect((await reading).headers()['x-player-id']).toBe(player.id)
  await page.route('**/v1/player/session', (r) =>
    r.fulfill({ json: { player: { ...player, id: 'two', email: 'two@example.test' } } }),
  )
  await page.evaluate(() => new BroadcastChannel('player-session').postMessage('changed'))
  await expect(page.locator('video')).toBeVisible()
  release()
  await finished
  await expect(page.getByText('Felis catus')).toHaveCount(0)
  await expect(page.getByRole('img', { name: 'Frozen photo' })).toHaveCount(0)
  await page.getByRole('button', { name: 'PROFILE' }).click()
  await page.getByRole('button', { name: /Edit nickname/ }).click()
  await expect(page.getByText('two@example.test')).toBeVisible()
})
