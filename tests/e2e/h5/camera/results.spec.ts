import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'
import { mock, player, scannerState } from '../../../fixtures/camera'
import { camera } from '../../../helpers/camera'

for (const reason of ['no_animal', 'unclear', 'ambiguous', 'outside', 'paused', 'failed'] as const) {
  test(
    'scan result ' + reason + ' releases the camera and Scan Again never submits',
    mock,
    async ({ page }) => {
      await camera(page, 'live')
      const id = randomUUID()
      const exhausted = reason === 'outside'
      const paused = reason === 'paused'
      const returned = reason === 'failed'
      const writes: string[] = []
      page.on('request', (r) => {
        if (['POST', 'PUT'].includes(r.method())) writes.push(r.url())
      })
      await page.route('**/v1/player/scanner?*', (r) =>
        r.fulfill({
          json: scannerState({
            dailyRemaining: exhausted ? 0 : paused || returned ? 5 : 4,
            extraRemaining: paused ? 1 : 0,
            used: exhausted ? 5 : paused || returned ? 0 : 1,
            restriction: exhausted ? 'exhausted' : null,
            resultId: id,
          }),
        }),
      )
      await page.route('**/observations/' + id + '/result?*', (r) =>
        r.fulfill({
          json: {
            id,
            reason,
            settlement: paused ? 'carryover' : returned ? 'returned' : 'used',
            species: paused
              ? { scientificName: 'Felis catus', commonName: { zh: '家猫', en: 'Domestic Cat' } }
              : exhausted
                ? { scientificName: 'Ailurus fulgens', commonName: { zh: '小熊猫', en: 'Red Panda' } }
                : null,
          },
        }),
      )
      await page.goto('/')
      const title = returned
        ? 'Card creation failed'
        : paused
          ? 'Collection paused'
          : exhausted
            ? 'Not in the Dex yet'
            : reason === 'no_animal'
              ? 'No animal found'
              : 'Hard to tell'
      await expect(page.getByRole('heading', { name: title })).toBeVisible()
      await expect(
        page.getByText(paused ? '1 added on the confirmation day' : returned ? '1 returned' : '1 used'),
      ).toBeVisible()
      await expect(page.getByText(/DR. LIN|ASK DR. LIN|SAVE TO DEX/)).toHaveCount(0)
      await expect(page.locator('html')).not.toHaveAttribute('data-request')
      if (exhausted) await expect(page.getByText('Ailurus fulgens')).toBeVisible()
      if (paused) await expect(page.getByText('6 SCANS', { exact: true })).toBeVisible()
      if (reason === 'no_animal' || paused || returned) {
        await page.reload()
        await expect(page.getByRole('heading', { name: title })).toBeVisible()
      }
      await page.getByRole('button', { name: 'SCAN AGAIN' }).click()
      if (exhausted) {
        await expect(page.getByText('All scans used')).toBeVisible()
        await expect(page.locator('html')).not.toHaveAttribute('data-request')
      } else {
        await expect(page.locator('video')).toBeVisible()
        await expect(page.getByRole('button', { name: 'SCAN', exact: true })).toBeEnabled()
      }
      expect(writes).toEqual([])
    },
  )
}

for (const revoked of [false, true])
  test(
    'a terminal result during ' +
      (revoked ? 'photo restore' : 'progress polling') +
      ' replaces the frozen view',
    mock,
    async ({ page }) => {
      await camera(page, 'live')
      const id = randomUUID()
      let ended = false
      await page.route('**/v1/player/scanner?*', (r) =>
        r.fulfill({
          json: scannerState({
            active: ended
              ? null
              : {
                  id,
                  submissionId: randomUUID(),
                  receivedAt: new Date().toISOString(),
                  remaining: 4,
                  status: 'queued',
                  charged: 1,
                },
            resultId: ended ? id : null,
            dailyRemaining: 4,
            used: ended ? 1 : 0,
          }),
        }),
      )
      await page.route('**/' + id + '/photo?*', (r) => {
        if (revoked) {
          ended = true
          return r.fulfill({ status: 404, json: { code: 'not_found' } })
        }
        return r.fulfill({ path: 'tests/fixtures/01D.png' })
      })
      await page.route('**/observations/' + id + '?*', (r) => {
        ended = true
        return r.fulfill({ json: { id, stage: 'unconfirmed', identification: null } })
      })
      await page.route('**/' + id + '/result?*', (r) =>
        r.fulfill({ json: { id, reason: 'no_animal', settlement: 'used', species: null } }),
      )
      await page.goto('/')
      await expect(page.getByText('No animal found')).toBeVisible()
      await expect(page.getByRole('img', { name: 'Frozen photo' })).toHaveCount(0)
      await expect(page.locator('video')).toHaveCount(0)
      await page.getByRole('button', { name: 'DEX' }).click()
      await page.getByRole('button', { name: 'SCAN', exact: true }).click()
      await expect(page.locator('video')).toBeVisible()
    },
  )

test('dismissed scan results stay dismissed across two accounts sharing a browser', mock, async ({ page }) => {
  await camera(page, 'live')
  const accounts = [randomUUID(), randomUUID()]
  const outcomes = [randomUUID(), randomUUID()]
  let current = 0
  await page.route('**/v1/player/session', (r) =>
    r.fulfill({ json: { player: { ...player, id: accounts[current] } } }),
  )
  await page.route('**/v1/player/scanner?*', (r) =>
    r.fulfill({ json: scannerState({ resultId: outcomes[current], dailyRemaining: 4, used: 1 }) }),
  )
  await page.route('**/observations/*/result?*', (r) =>
    r.fulfill({
      json: { id: outcomes[current], reason: 'no_animal', settlement: 'used', species: null },
    }),
  )
  for (current of [0, 1]) {
    await page.goto('/')
    await page.getByRole('button', { name: 'SCAN AGAIN' }).click()
    await expect(page.locator('video')).toBeVisible()
  }
  current = 0
  await page.reload()
  await expect(page.locator('video')).toBeVisible()
  const keys = await page.evaluate(() => Object.keys(localStorage).join(' '))
  for (const account of accounts) expect(keys).not.toContain(account)
})
