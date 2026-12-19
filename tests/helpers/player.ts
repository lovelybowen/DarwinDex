import type { Recovery } from '../../apps/api/src/recovery.js'
import {
  controlledReceipts,
  identifyFixture,
  illustrateFixture,
} from '../../apps/api/src/controlled-scans.js'
import { illustrateScan } from '../../apps/api/src/illustration.js'
import { identifyScan } from '../../apps/api/src/identification.js'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { app, type player } from '../fixtures/player.js'

export const recovery: Recovery = {
  ...controlledReceipts,
  active: async () => false,
  resume: async (task) => {
    await identifyScan(task, identifyFixture)
    await illustrateScan(task, illustrateFixture)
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

export async function growth(p: ReturnType<typeof player>) {
  const reply = await p.request('growth')
  assert.equal(reply.status, 200)
  return reply.json()
}
