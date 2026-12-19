import {
  recoverScan,
  reportCall,
  saveIllustration,
  illustrateScan,
  identifyScan,
} from '../../../apps/api/src/modules/scans/index.js'
import { RejectedUnbilled, PermanentScanFailure } from '@darwindex/jobs/scans'
import { reconcileFee } from '../../../apps/api/src/modules/billing/index.js'
import type { Recovery } from '../../../apps/api/src/recovery.js'
import { identifyFixture, illustrateFixture } from '../../../apps/api/src/infrastructure/models.js'
import { controlledIdentification } from '@darwindex/ai/controlled-identification'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { test } from 'node:test'
import { createApp } from '../../../apps/api/src/app.js'
import { admin, localSql } from '../../fixtures/services.js'
import { acceptedScan } from '../../fixtures/player.js'
import { recovery, offlineTick } from '../../helpers/player.js'

function ageScan(id: string, seconds: number) {
  localSql(
    "update public.player_scans set received_at=now()-:'seconds'::int*interval '1 second' where id=:'id'",
    { id, seconds: String(seconds) },
  )
}

test('a missed dispatch and a prepared but unsent call recover without a browser or a duplicate charge', async () => {
  const { id, p, check } = await acceptedScan()
  let resumes = 0
  const services: Recovery = {
    ...recovery,
    active: async (workflow) => workflow === 'still-running',
    resume: async (task) => {
      resumes++
      await recovery.resume(task)
    },
  }
  await recoverScan(id, 'still-running', services)
  await recoverScan(id, 'status-unavailable', {
    ...services,
    active: async () => {
      throw new Error()
    },
  })
  assert.equal(resumes, 0)
  const { data } = await admin
    .rpc('prepare_scan_call', { task: id, phase: 'identification' })
    .throwOnError()
  assert.partialDeepStrictEqual(data, { ref: id + '/identification' })
  await Promise.all([recoverScan(id, null, services), recoverScan(id, 'stopped', services)])
  assert.equal((await (await check()).json()).drawing, 'ready')
  assert.equal((await p.scanner()).remaining, 4)
  assert.equal(
    localSql(
      `select count(*) from public.scan_calls where observation_id=:'id' and status='saved' and attempt=1`,
      { id },
    ),
    '2',
  )
  const refs = [id + '/identification', id + '/illustration']
  const balance = () =>
    localSql(
      `select micros,original_micros,reconciled_at is not null from public.scan_reservations where observation_id=:'id'`,
      { id },
    )
  await reconcileFee(admin, id, refs[0]!, services)
  assert.equal(balance(), '60000|60000|f')
  await Promise.all(refs.map((ref) => reconcileFee(admin, id, ref, services)))
  assert.equal(balance(), '51000|60000|t')
})

test('only the rejected step gets two additional attempts with jitter and cannot fail before minute 15', async () => {
  const { id, p, check } = await acceptedScan()
  await identifyScan(id, identifyFixture)
  const attempts: string[] = []
  const reject = () =>
    illustrateScan(id, async (input) => {
      attempts.push(input.callId)
      throw new RejectedUnbilled()
    })
  const delays = await Promise.all([reject(), reject()])
  const first = Math.max(...delays)
  assert.ok(first >= 2000 && first <= 2250)
  await new Promise((resolve) => setTimeout(resolve, first))
  const second = await reject()
  assert.ok(second >= 5000 && second <= 5250)
  await new Promise((resolve) => setTimeout(resolve, second))
  assert.equal(await reject(), 0)
  assert.equal(await reject(), 0)
  const ref = id + '/illustration'
  assert.deepEqual(attempts, [ref, ref + '/2', ref + '/3'])
  const intervals = localSql(
    `select count(*) from (
    select attempt, created_at-lag(reported_at) over(order by attempt) as gap from public.scan_calls
    where observation_id=:'id' and step='illustration' and actual_micros=0
  ) r where (attempt=2 and gap>=interval '2 seconds') or (attempt=3 and gap>=interval '5 seconds')`,
    { id },
  )
  assert.equal(intervals, '2')
  ageScan(id, 299)
  assert.equal(await recoverScan(id, null, recovery), 'recover')
  ageScan(id, 300)
  assert.equal(await recoverScan(id, null, recovery), 'verify')
  ageScan(id, 899)
  assert.equal(await recoverScan(id, null, recovery), 'verify')
  assert.equal((await p.scanner()).remaining, 4)
  ageScan(id, 900)
  assert.equal(await recoverScan(id, null, recovery), 'failed')
  assert.deepEqual(await (await check()).json(), { id, stage: 'failed', identification: null })
  assert.partialDeepStrictEqual(await p.scanner(), { remaining: 5, active: null, resultId: id })
  assert.deepEqual(
    await (await p.request('observations/' + id + '/result?instanceId=' + p.instanceId)).json(),
    { id, reason: 'failed', species: null, settlement: 'returned' },
  )
  assert.equal(
    localSql(
      "select count(*) from public.scan_calls where observation_id=:'id' and step='identification'",
      { id },
    ),
    '1',
  )
})

test('no reply means one alert and a held budget, never a second purchase or a refund', async () => {
  const { id, p, check } = await acceptedScan()
  let calls = 0
  await identifyScan(id, async () => {
    calls++
    throw new Error('timeout')
  })
  const pending: Recovery = {
    ...recovery,
    lookup: async (ref) => {
      assert.equal(ref, id + '/identification')
      return { state: 'unknown' }
    },
    resume: async () => {
      calls++
    },
  }
  ageScan(id, 901)
  assert.equal(await recoverScan(id, null, pending), 'alert')
  assert.equal(await recoverScan(id, null, pending), 'unresolved')
  assert.equal(calls, 1)
  assert.equal((await (await check()).json()).stage, 'unknown')
  assert.equal((await p.scanner()).remaining, 4)
  assert.equal(
    localSql(
      `select micros,actual_micros is null,alerted_at is not null
    from public.scan_reservations join public.scan_calls using(observation_id)
    join public.scan_tasks using(observation_id) where observation_id=:'id'`,
      { id },
    ),
    '60000|t|t',
  )
  const candidate = await controlledIdentification({ photo: Uint8Array.of(1) })
  await recoverScan(id, null, { ...recovery, lookup: async () => ({ state: 'identified', candidate }) })
  assert.equal((await (await check()).json()).drawing, 'ready')
  assert.equal(
    localSql("select count(*) from public.scan_calls where observation_id=:'id'", { id }),
    '2',
  )
})

test('recover both lost provider receipts and a saved private illustration before calling again', async () => {
  const { id, check } = await acceptedScan()
  await identifyScan(id, async (input) => {
    await identifyFixture(input)
    throw new Error('lost identification receipt')
  })
  let draws = 0
  await recoverScan(id, null, {
    ...recovery,
    resume: async (task) => {
      await illustrateScan(task, async (input) => {
        draws++
        await illustrateFixture(input)
        throw new Error('lost illustration receipt')
      })
    },
  })
  assert.equal((await (await check()).json()).drawing, 'unknown')
  await recoverScan(id, null, recovery)
  assert.equal((await (await check()).json()).drawing, 'ready')
  assert.equal(draws, 1)

  const other = await acceptedScan()
  await identifyScan(other.id, identifyFixture)
  await illustrateScan(other.id, async (input) => {
    await saveIllustration(other.id, await illustrateFixture(input))
    throw new Error('lost storage receipt')
  })
  ageScan(other.id, 960)
  let requests = 0
  const stored: Recovery = {
    ...recovery,
    lookup: async () => {
      requests++
      return { state: 'failed' }
    },
  }
  await Promise.all([recoverScan(other.id, null, stored), recoverScan(other.id, null, stored)])
  assert.equal(requests, 0)
  assert.equal((await (await other.check()).json()).drawing, 'ready')
  assert.equal(
    localSql("select count(*) from public.player_cards where observation_id=:'id'", { id: other.id }),
    '1',
  )
})

test('cross-day final failure settles once, late success only settles its original UTC invoice', async () => {
  const { id, p, check } = await acceptedScan()
  const ref = id + '/identification'
  localSql(
    `update public.player_scans set received_at=received_at-interval '1 day',game_day=game_day-1 where id=:'id';
    update public.scan_reservations set budget_day=budget_day-1 where observation_id=:'id'`,
    { id },
  )
  await identifyScan(id, async () => {
    throw new PermanentScanFailure()
  })
  const states = await Promise.all(Array.from({ length: 6 }, () => recoverScan(id, null, recovery)))
  assert.equal(states.filter((x) => x === 'failed').length, 1)
  assert.equal((await p.request('observations/' + id + '/photo?instanceId=' + p.instanceId)).status, 404)
  assert.deepEqual(
    await (await p.request('observations/' + id + '/result?instanceId=' + p.instanceId)).json(),
    { id, reason: 'failed', species: null, settlement: 'carryover' },
  )
  assert.equal(
    localSql(
      "select micros,reconciled_at is null from public.scan_reservations where observation_id=:'id'",
      { id },
    ),
    '60000|t',
  )
  assert.partialDeepStrictEqual(await (await p.request('growth')).json(), {
    dailyRemaining: 5,
    extraRemaining: 1,
    today: { scans: 0, used: 0, returned: 1, cards: 0 },
  })
  const late: Recovery = {
    ...recovery,
    invoice: async () => ({ amount: 1800, provider: 'mock', units: { tokens: 110 } }),
  }
  await Promise.all([
    reconcileFee(admin, id, ref, late),
    reconcileFee(admin, id, ref, late),
    reportCall(id, ref, 'saved', await controlledIdentification({ photo: Uint8Array.of(1) })),
  ])
  await recovery.resume(id)
  assert.partialDeepStrictEqual(await p.scanner(), {
    active: null,
    remaining: 6,
    extraRemaining: 1,
    resultId: id,
  })
  assert.deepEqual(await (await check()).json(), { id, stage: 'failed', identification: null })
  assert.equal(
    localSql(
      `select micros,actual_micros,budget_day=(s.received_at at time zone 'UTC')::date,
    reconciled_at is not null,not exists(select from public.player_cards where observation_id=:'id')
    from public.scan_calls join public.scan_reservations using(observation_id)
    join public.player_scans s on s.id=observation_id where observation_id=:'id'`,
      { id },
    ),
    '1800|1800|t|t|t',
  )
})

test('independently authorized recovery tick handles missed dispatch once and checks invoices without players', async (t) => {
  const { id, check } = await acceptedScan()
  const secret = randomUUID()
  const before = process.env.SCAN_RECOVERY_SECRET
  t.after(() => {
    if (before) process.env.SCAN_RECOVERY_SECRET = before
    else delete process.env.SCAN_RECOVERY_SECRET
  })
  process.env.SCAN_RECOVERY_SECRET = secret
  let resumed = 0
  const api = createApp(undefined, Date.now, undefined, {
    ...recovery,
    resume: async (task) => {
      if (task === id) {
        resumed++
        await recovery.resume(task)
      }
    },
    lookup: async () => ({ state: 'unknown' }),
    invoice: async (ref) => (ref.startsWith(id + '/') ? recovery.invoice(ref) : null),
  })
  const tick = (token: string) =>
    api.request('/internal/scan-recovery', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token },
    })
  localSql("update public.scan_tasks set recovery_at='-infinity' where observation_id=:'id'", { id })
  assert.equal((await tick(randomUUID())).status, 404)
  assert.equal(resumed, 0)
  await Promise.all([tick(secret), tick(secret)])
  assert.equal(resumed, 1)
  assert.equal((await (await check()).json()).drawing, 'ready')
  localSql("update public.scan_calls set next_fee_check='-infinity' where observation_id=:'id'", { id })
  await tick(secret)
  assert.equal(
    localSql(
      `select micros from public.scan_reservations where observation_id=:'id' and reconciled_at is not null`,
      { id },
    ),
    '51000',
  )
  assert.equal(
    localSql(`select not has_table_privilege('anon','public.scan_calls','select')
    and not has_table_privilege('authenticated','public.scan_calls','update')
    and not has_function_privilege('authenticated','public.due_scan_tasks()','execute')
    and not has_function_privilege('anon','public.report_scan_call(uuid,text,text,jsonb)','execute')`),
    't',
  )
})

test('a live call is checked after five minutes and a failed lookup still raises the 15-minute alert', async () => {
  const { id, p } = await acceptedScan()
  const ref = id + '/identification'
  await admin.rpc('prepare_scan_call', { task: id, phase: 'identification' }).throwOnError()
  await admin.rpc('send_scan_call', { task: id, ref }).throwOnError()
  let lookups = 0
  const service: Recovery = {
    ...recovery,
    active: async () => true,
    lookup: async (key) => {
      assert.equal(key, ref)
      lookups++
      throw new Error('unavailable')
    },
  }
  ageScan(id, 299)
  assert.equal(await recoverScan(id, 'running', service), 'recover')
  assert.equal(lookups, 0)
  ageScan(id, 300)
  await assert.rejects(recoverScan(id, 'running', service), /unavailable/)
  assert.equal(
    localSql("select stage from public.scan_tasks where observation_id=:'id'", { id }),
    'unknown',
  )
  assert.equal(lookups, 1)
  ageScan(id, 900)
  await assert.rejects(recoverScan(id, 'running', service), /unavailable/)
  assert.equal(
    localSql("select stage,alerted_at is not null from public.scan_tasks where observation_id=:'id'", {
      id,
    }),
    'unknown|t',
  )
  assert.partialDeepStrictEqual(await p.scanner(), { remaining: 4, active: { id } })
})

test('positive cost proof prevents retry and a late illustration cannot revive a final failure', async () => {
  const { id, p, check } = await acceptedScan()
  await identifyScan(id, identifyFixture)
  await illustrateScan(id, async () => {
    throw new Error('connection closed')
  })
  const ref = id + '/illustration'
  await reconcileFee(admin, id, ref, {
    ...recovery,
    invoice: async () => ({ amount: 42000, provider: 'paid', units: { images: 1 } }),
  })
  assert.equal(await reportCall(id, ref, 'rejected'), 0)
  ageScan(id, 900)
  assert.equal(
    await recoverScan(id, null, { ...recovery, lookup: async () => ({ state: 'failed' }) }),
    'failed',
  )
  await reportCall(id, ref, 'saved')
  await recovery.resume(id)
  assert.equal((await (await check()).json()).stage, 'failed')
  assert.equal(
    (await p.request('observations/' + id + '/illustration?instanceId=' + p.instanceId)).status,
    404,
  )
  assert.equal(
    localSql("select count(*) from public.player_cards where observation_id=:'id'", { id }),
    '0',
  )
  assert.equal(
    localSql("select count(*) from public.scan_calls where observation_id=:'id'", { id }),
    '2',
  )
})

test('a pause during prepared or unconfirmed drawing settles without another paid call', async (t) => {
  const species = 'f883c440-473b-4983-80a0-c04a13095108'
  const unpause = () => {
    localSql("delete from public.scan_pauses where species_id=:'species'", { species })
  }
  t.after(unpause)
  for (const sent of [false, true]) {
    const { id, p, check } = await acceptedScan()
    await identifyScan(id, identifyFixture)
    const ref = id + '/illustration'
    await admin.rpc('prepare_scan_call', { task: id, phase: 'illustration' }).throwOnError()
    if (sent) await admin.rpc('send_scan_call', { task: id, ref }).throwOnError()
    localSql("insert into public.scan_pauses(species_id) values(:'species')", { species })
    let calls = 0
    if (sent) await recoverScan(id, 'pending', { ...recovery, active: async () => true })
    else
      await illustrateScan(id, async () => {
        calls++
        throw new Error()
      })
    assert.equal(calls, 0)
    assert.equal((await (await check()).json()).stage, 'paused')
    assert.partialDeepStrictEqual(await p.scanner(), { remaining: 5, active: null })
    assert.equal(
      localSql(`select status,actual_micros from public.scan_calls where call_id=:'ref'`, { ref }),
      sent ? 'sent|' : 'not_sent|0',
    )
    unpause()
  }
})

test('one unavailable receipt and one invoice failure leave other records recoverable in the same tick', async () => {
  const tasks = [(await acceptedScan()).id, (await acceptedScan()).id]
  for (const id of tasks) {
    await identifyScan(id, async (input) => {
      await identifyFixture(input)
      throw new Error('lost response')
    })
    localSql(
      `update public.scan_tasks set recovery_at='-infinity' where observation_id=:'id';
       update public.scan_calls set next_fee_check='-infinity' where observation_id=:'id'`,
      { id },
    )
  }
  const refs = tasks.map((id) => id + '/identification')
  const lookups: string[] = []
  const invoices: string[] = []
  const api = createApp(undefined, Date.now, undefined, {
    ...recovery,
    async lookup(ref) {
      if (!refs.includes(ref)) return { state: 'unknown' }
      lookups.push(ref)
      if (lookups.length === 1) throw new Error('receipt unavailable')
      return recovery.lookup(ref)
    },
    async invoice(ref) {
      if (!refs.includes(ref)) return null
      invoices.push(ref)
      if (invoices.length === 1) throw new Error('invoice unavailable')
      return recovery.invoice(ref)
    },
    async resume(id) {
      if (tasks.includes(id)) await recovery.resume(id)
    },
  })
  const result = await offlineTick(503, api)
  assert.equal(result.errors, 2)
  assert.deepEqual(new Set(lookups), new Set(refs))
  assert.deepEqual(new Set(invoices), new Set(refs))
  for (const ref of refs) {
    const result = localSql("select status,actual_micros from public.scan_calls where call_id=:'ref'", {
      ref,
    })
    assert.equal(
      result,
      (ref === lookups[0] ? 'unknown' : 'saved') + '|' + (ref === invoices[0] ? '' : '1000'),
    )
  }
})
