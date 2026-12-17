import type { components } from '@darwindex/contracts/player'
import { expect, type Page } from '@playwright/test'

export type Layers = Pick<components['schemas']['PendingCard'], 'range' | 'discovery'>
export const point = { longitude: 103.82123, latitude: 1.35213 }
export const range: components['schemas']['SpeciesRange'] = {
  type: 'Feature',
  properties: {
    source: { zh: '合成来源', en: 'Fixture atlas' },
    precision: { zh: '预测示意', en: 'Predicted overview' },
  },
  geometry: {
    type: 'MultiPolygon',
    coordinates: [
      [
        [
          [0, 0],
          [10, 0],
          [0, 10],
          [0, 0],
        ],
      ],
    ],
  },
}

export async function checkMap(page: Page, layers: Layers, credit: string) {
  const open = page.getByRole('button', { name: 'Enlarge map' })
  const panel = page.getByRole('dialog', { name: 'MAP' })
  const article = page.locator('article')
  await expect(article.getByText('Scout', { exact: true })).toBeVisible()
  if (!layers.range && !layers.discovery) {
    await expect(open).toHaveCount(0)
    return
  }
  const path = 'svg[viewBox="-180 -90 360 180"] path'
  await expect(open.locator(path)).toHaveCount(layers.range ? 1 : 0)
  await open.click()
  await expect(panel).toContainText(credit)
  await expect(panel.locator(path)).toHaveCount(layers.range ? 1 : 0)
  if (layers.range) {
    await expect(panel).toContainText('Fixture atlas · Predicted overview')
    await expect(panel.locator(path)).toHaveAttribute('d', 'M0,0 10,0 0,-10 0,0Z')
  } else await expect(panel).toContainText('No range data')
  await panel.getByRole('button', { name: 'Zoom in' }).click()
  await panel.getByRole('button', { name: 'Reset map' }).click()
  const pin = panel.getByRole('button', { name: 'Your discovery' })
  if (layers.discovery) {
    await pin.click()
    await expect(panel.getByText('Singapore', { exact: true })).toBeVisible()
    await expect(panel.locator('section:focus')).toContainText('Only you')
  } else {
    await expect(pin).toHaveCount(0)
    await expect(panel).toContainText('No location was recorded')
  }
  await panel.getByRole('button', { name: 'BACK TO CARD' }).click()
  await expect(open).toBeFocused()
}
