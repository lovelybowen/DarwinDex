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

export async function checkMap(page: Page, layers: Layers, date: string) {
  const article = page.locator('article')
  const open = article.getByRole('button', { name: 'Enlarge map' })
  await expect(article.getByText('Scout', { exact: true })).toBeVisible()
  await expect(article.locator('time')).toHaveText(date)
  if (!layers.range && !layers.discovery) {
    await expect(open).toHaveCount(0)
    return
  }
  const paths = article.locator('svg[viewBox="-180 -90 360 180"] path')
  await expect(paths).toHaveCount(layers.range ? 1 : 0)
  const height = (await open.boundingBox())!.height
  await open.click()
  const reset = article.getByRole('button', { name: 'Reset map' })
  await expect(reset).toHaveAttribute('aria-expanded', 'true')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect((await reset.boundingBox())!.height).toBeCloseTo(height * 2, 0)
  await expect(paths).toHaveCount(layers.range ? 1 : 0)
  if (layers.range) {
    await expect(article).toContainText('Fixture atlas · Predicted overview')
    await expect(paths).toHaveAttribute('d', 'M0,0 10,0 0,-10 0,0Z')
  }
  const pin = article.getByRole('button', { name: 'Your discovery' })
  if (layers.discovery) {
    await expect(article.getByText('Singapore')).toHaveCount(0)
    await pin.click()
    await expect(article.getByText('Singapore', { exact: true })).toBeVisible()
  } else await expect(pin).toHaveCount(0)
  await reset.click({ position: { x: 15, y: 15 } })
  await expect(open).toBeFocused()
  await expect(pin).toHaveCount(0)
  expect((await open.boundingBox())!.height).toBe(height)
}
