import { randomUUID } from 'node:crypto'
import type { Page } from '@playwright/test'
import sharp from 'sharp'
import { player, scannerState } from '../fixtures/camera'
import { defaultProfile, summary } from '../fixtures/growth'
import type { Layers } from './map'

export async function camera(
  page: Page,
  mode: 'denied' | 'live' | 'missing' | 'late' | 'basic' | 'unknown' | 'front',
) {
  await page.route('**/v1/player/scan-balance', (route) => route.abort())
  await page.route('**/v1/player/session', (route) => route.fulfill({ json: { player } }))
  await page.route('**/v1/player/profile', (r) => r.fulfill({ json: defaultProfile }))
  await page.route('**/v1/player/growth', (r) => r.fulfill({ json: summary }))
  await page.route('**/v1/player/dex*', (route) =>
    route.fulfill({
      json: {
        serverTime: new Date().toISOString(),
        nextDeadline: null,
        unread: false,
        openSpecies: 0,
        collectedSpecies: 0,
        next: null,
        entries: [],
      },
    }),
  )
  await page.route('**/v1/player/scanner?*', (route) =>
    route.fulfill({ json: { allowance: 5, remaining: 5, active: null, restriction: null } }),
  )
  await page.addInitScript((mode) => {
    const record = (key: string, value: unknown) => {
      document.documentElement.dataset[key] = JSON.stringify(value)
    }
    navigator.geolocation.getCurrentPosition = (_, denied) => {
      record('locationRequested', true)
      denied?.({ code: 1, message: 'Denied', PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 })
    }
    if (mode === 'missing') {
      Object.defineProperty(navigator, 'mediaDevices', { value: undefined })
      return
    }
    navigator.mediaDevices.getUserMedia = async (request) => {
      record('request', request)
      if (mode === 'denied') throw new DOMException('Denied', 'NotAllowedError')
      const canvas = document.createElement('canvas')
      canvas.width = 640
      canvas.height = 480
      const stream = canvas.captureStream(5)
      const track = stream.getVideoTracks()[0]!
      const stop = track.stop.bind(track)
      track.stop = () => {
        stop()
        record('released', track.readyState)
      }
      if (mode === 'late')
        await new Promise((resolve) => window.addEventListener('grant', resolve, { once: true }))
      track.getSettings = () => ({
        facingMode: mode === 'front' ? 'user' : mode === 'unknown' ? undefined : 'environment',
      })
      if (mode === 'live') {
        track.getCapabilities = () => ({
          facingMode: ['environment'],
          focusMode: ['continuous'],
          pointsOfInterest: true,
          torch: [true, false],
          zoom: { min: 1, max: 3, step: 0.25 },
        })
        let settings = { facingMode: 'environment', torch: false, zoom: 1 }
        track.getSettings = () => settings
        track.applyConstraints = async (constraints) => {
          settings = { ...settings, ...constraints?.advanced?.[0] } as typeof settings
          record('settings', settings)
        }
      }
      canvas.getContext('2d')!.fillRect(0, 0, 640, 480)
      return stream
    }
    window.addEventListener('allow', () => {
      mode = 'live'
    })
  }, mode)
}

export async function pendingCard(
  page: Page,
  exhausted = false,
  restoring?: { id: string; submissionId: string; cardId: string; progress: Promise<void> },
  layers: Layers = {},
) {
  if (!restoring) await page.clock.install()
  await camera(page, 'live')
  const id = restoring?.id ?? randomUUID()
  const cardId = restoring?.cardId ?? randomUUID()
  const art = await sharp('tests/fixtures/01D.png').resize(1024, 1024).png().toBuffer()
  const now = '2026-12-15T12:29:05Z'
  const active = {
    id,
    submissionId: restoring?.submissionId ?? randomUUID(),
    receivedAt: '2026-12-15T11:59:30Z',
    status: 'queued' as const,
    charged: 1 as const,
    remaining: exhausted ? 0 : 4,
  }
  let ended = false
  await page.route('**/v1/player/scanner?*', (r) =>
    r.fulfill({
      json: scannerState({
        active: ended ? null : active,
        serverTime: now,
        dailyRemaining: active.remaining,
        used: exhausted ? 5 : 1,
        restriction: exhausted ? 'exhausted' : null,
      }),
    }),
  )
  await page.route('**/' + id + '/photo?*', (r) => r.fulfill({ path: 'tests/fixtures/01D.png' }))
  await page.route('**/' + id + '/illustration?*', (r) =>
    r.fulfill({ body: art, contentType: 'image/png' }),
  )
  await page.route('**/observations/' + id + '?*', async (r) => {
    await restoring?.progress
    return r.fulfill({
      json: {
        id,
        stage: 'identified',
        drawing: 'ready',
        cardId,
        identification: {
          scientificName: 'Felis catus',
          commonName: { zh: '家猫', en: 'Domestic Cat' },
          traits: [{ zh: '白胸毛', en: 'White bib' }],
          guide: { zh: '白胸毛', en: 'White bib' },
        },
      },
    })
  })
  await page.route('**/' + id + '/card?*', (r) =>
    r.fulfill({
      json: {
        ...layers,
        id: cardId,
        nickname: 'Scout',
        rarity: 'common',
        foundOn: '2026-12-15',
        createdAt: '2026-12-15T12:00:00Z',
        expiresAt: '2026-12-15T12:30:00Z',
        serverTime: now,
        stats: [58, 62, 44, 86, 65, 70],
        introduction: { zh: '家猫', en: 'Domestic Cat' },
        fact: { zh: '胡须能帮助猫感知附近的障碍物。', en: 'Whiskers' },
      },
    }),
  )
  const writes: string[] = []
  page.on('request', (r) => {
    if (r.method() === 'POST') writes.push(r.url())
  })
  await page.goto('/')
  return {
    writes,
    id,
    submissionId: active.submissionId,
    cardId,
    commit: () => {
      ended = true
    },
  }
}
