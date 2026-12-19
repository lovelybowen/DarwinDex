import type { Recovery } from '../../apps/api/src/recovery.js'
import { controlledReceipts } from '../../apps/api/src/infrastructure/models.js'
import { illustrateScan, identifyScan } from '../../apps/api/src/modules/scans/index.js'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { app, type player } from '../fixtures/player.js'

export const recovery: Recovery = {
  ...controlledReceipts,
  active: async () => false,
  resume: async (task) => {
    await identifyScan(task)
    await illustrateScan(task)
  },
}

export async function offlineTick(expected = 200, api = app) {
  const token = randomUUID()
  const previous = process.env.SCAN_RECOVERY_SECRET
  process.env.SCAN_RECOVERY_SECRET = token
  const tick = (secret: string) =>
    api.request('/internal/scan-recovery', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + secret },
    })
  try {
    assert.equal((await tick(randomUUID())).status, 404)
    const result = await tick(token)
    assert.equal(result.status, expected)
    return await result.json()
  } finally {
    if (previous === undefined) delete process.env.SCAN_RECOVERY_SECRET
    else process.env.SCAN_RECOVERY_SECRET = previous
  }
}

export async function tickWithoutModels() {
  const species = process.env.CONTROLLED_SPECIES
  delete process.env.CONTROLLED_SPECIES
  try {
    const result = await offlineTick()
    assert.partialDeepStrictEqual(result, { scans: 0, invoices: 0 })
  } finally {
    if (species !== undefined) process.env.CONTROLLED_SPECIES = species
  }
}

export async function growth(p: ReturnType<typeof player>) {
  const reply = await p.request('growth')
  assert.equal(reply.status, 200)
  return reply.json()
}
