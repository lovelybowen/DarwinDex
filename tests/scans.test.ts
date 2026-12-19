import { beforeReply } from './concurrency.js'
import { regionalSelection } from '../apps/api/src/region.js'
import { recoverScan, reconcileFee, type Recovery } from '../apps/api/src/recovery.js'
import { RejectedUnbilled, PermanentScanFailure, reportCall } from '../apps/api/src/scan-calls.js'
import {
  controlledReceipts,
  identifyFixture,
  illustrateFixture,
} from '../apps/api/src/controlled-scans.js'
import { saveIllustration, illustrateScan } from '../apps/api/src/illustration.js'
import { controlledIllustration } from '../packages/ai/controlled-illustration.js'
import { privatePhotos } from '../apps/api/src/photos.js'
import { identifyScan } from '../apps/api/src/identification.js'
import { controlledIdentification } from '../packages/ai/controlled-identification.js'
import sharp from 'sharp'
import assert from 'node:assert/strict'
import { randomUUID, createHmac, createHash } from 'node:crypto'
import { test as runTest } from 'node:test'
import { createApp } from '../apps/api/src/app.js'
import { admin, localSql, reference, sample, storage, seedStorage, bucket, catalogBucket } from './fixtures.js'

// Unregistered cases still run on the data runner so inventory drift fails CI.
const part = process.env.DARWINDEX_NODE_PART
const late = new Set<string>(JSON.parse(process.env.DARWINDEX_LATE_SCANS ?? '[]'))
function test(name: string, check: runTest.TestFn) {
  if (!part || late.has(name) === (part === 'node')) return runTest(name, check)
}

const app = createApp()

function player(existingId?: string, api = app) {
  const token = randomUUID()
  const id = existingId ?? randomUUID()
  const instanceId = randomUUID()
  const email = id + '@example.test'
  const hash = createHmac('sha256', process.env.SUPABASE_SERVICE_ROLE_KEY!)
    .update('player-login:' + token)
    .digest('hex')
  const createPlayer = existingId
    ? ''
    : `insert into auth.users(id,email,email_confirmed_at) values (:'id',:'email',now());
       insert into public.player_admissions values (:'email');
       insert into public.players(id,identity_id,nickname,time_zone) values (:'id',:'id','Scout','Asia/Tokyo');`
  localSql(
    `${createPlayer}
     insert into public.player_sessions(token_hash,player_id) values (:'hash',:'id')`,
    { id, email, hash },
  )
  const request = (path: string, body?: object, expectedPlayer = id) =>
    api.request('/v1/player/' + path, {
      method: body ? (path === 'profile' ? 'PATCH' : 'POST') : 'GET',
      headers: {
        cookie: 'player=' + token,
        'content-type': 'application/json',
        'x-player-id': expectedPlayer,
      },
      body: JSON.stringify(body),
    })
  async function put(photo: Buffer, upload = reference(photo)) {
    const ticket = await request('uploads', upload)
    assert.equal(ticket.status, 200)
    const { putUrl } = await ticket.json()
    assert.equal(new URL(putUrl).searchParams.get('X-Amz-Expires'), '300')
    const sent = await fetch(putUrl, {
      method: 'PUT',
      body: new Uint8Array(photo),
      headers: { 'content-type': 'image/jpeg' },
    })
    assert.ok(sent.ok)
    return { ...upload, instanceId }
  }
  return {
    id,
    instanceId,
    request,
    put,
    scanner: async () => (await request('scanner?instanceId=' + instanceId)).json(),
  }
}

test('temporary player upload leaves the game-day balance and browser slot untouched', async () => {
  const p = player()
  const body = await p.put((await sample()).photo)
  assert.partialDeepStrictEqual(await p.scanner(), { remaining: 5, active: null })
  assert.equal((await p.request('submissions/' + body.submissionId)).status, 404)
})

test('concurrent submissions return one immutable receipt, charge and task', async () => {
  const p = player()
  const body = await p.put((await sample()).photo)
  const send = () => p.request('observations', body)
  const responses = await Promise.all([send(), send()])
  const original = await responses[0]!.json()
  assert.partialDeepStrictEqual(original, {
    submissionId: body.submissionId,
    remaining: 4,
    charged: 1,
    status: 'queued',
  })
  assert.ok(Date.parse(original.receivedAt) <= Date.now() + 1000)
  assert.deepEqual(await responses[1]!.json(), original)
  assert.deepEqual(await (await p.request('submissions/' + body.submissionId)).json(), original)
  assert.partialDeepStrictEqual(await p.scanner(), { active: original, remaining: 4, restriction: null })
  assert.equal(
    localSql(
      `select count(*) from public.scan_tasks t join public.scan_reservations r using(observation_id)
    where observation_id=:'id' and micros=60000`,
      { id: original.id },
    ),
    '1',
  )
  assert.equal((await p.request('observations', { ...body, bytes: 1 })).status, 409)
  assert.deepEqual(await (await send()).json(), original)
})

test('rejected JPEG, metadata and foreign upload cannot occupy the scanner', async () => {
  const p = player()
  const other = player()
  const { photo } = await sample()
  const foreign = await other.put(photo)
  assert.equal((await p.request('observations', foreign)).status, 422)
  for (const bad of [
    photo.subarray(0, -8),
    Buffer.alloc(48),
    await sharp(photo)
      .withExif({ IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '12/1 34/1 56/1' } })
      .jpeg()
      .toBuffer(),
  ]) {
    const body = await p.put(bad)
    assert.equal((await p.request('observations', body)).status, 422)
  }
  assert.equal(
    (
      await p.request(
        'observations',
        await p.put(photo, { ...reference(photo), sha256: '0'.repeat(64) }),
      )
    ).status,
    422,
  )
  assert.partialDeepStrictEqual(await p.scanner(), { remaining: 5, active: null })
  assert.equal((await other.request('observations', foreign)).status, 200)
  assert.equal((await p.request('submissions/' + foreign.submissionId)).status, 404)
})

test('only the owner in the active browser can restore the frozen photo', async () => {
  const p = player()
  const body = await p.put((await sample()).photo)
  const { id } = await (await p.request('observations', body)).json()
  const path = 'observations/' + id + '/photo?instanceId='
  const photo = await p.request(path + p.instanceId)
  assert.equal(photo.status, 200)
  assert.match(photo.headers.get('cache-control')!, /no-store/)
  assert.equal((await sharp(await photo.arrayBuffer()).metadata()).format, 'jpeg')
  assert.equal((await player().request(path + p.instanceId)).status, 404)
  assert.equal((await p.request(path + randomUUID())).status, 404)
  localSql("update public.players set disabled=true where id=:'id'", { id: p.id })
  assert.equal((await p.request(path + p.instanceId)).status, 401)
})

test('same-browser competition, policy and budget refusals leave no partial acceptance', async (t) => {
  const p = player()
  const { photo } = await sample()
  const a = await p.put(photo),
    b = await p.put(photo)
  const send = (body: object) => p.request('observations', body)
  const attempts = await Promise.all([send(a), send(b)])
  assert.deepEqual(attempts.map((r) => r.status).sort(), [200, 409])
  assert.partialDeepStrictEqual(await attempts.find((r) => !r.ok)!.json(), { code: 'occupied' })
  const first = await attempts.find((r) => r.ok)!.json()
  const next = { ...(await p.put(photo)), instanceId: randomUUID() }
  const restore = localSql(
    "select format('update public.scan_policy set enabled=%L, daily_limit_micros=%L',enabled,daily_limit_micros) from public.scan_policy",
  )
  t.after(() => {
    localSql(restore)
  })
  for (const [policy, code] of [
    ['enabled=false', 'paused'],
    ['enabled=true,daily_limit_micros=0', 'budget'],
  ]) {
    localSql('update public.scan_policy set ' + policy)
    assert.deepEqual(await (await send(next)).json(), {
      code,
      retryable: false,
      submissionId: next.submissionId,
    })
    assert.equal((await p.request('submissions/' + next.submissionId)).status, 404)
    assert.partialDeepStrictEqual(await p.scanner(), { remaining: 4, active: first, restriction: code })
    assert.deepEqual(await (await send(first.submissionId === a.submissionId ? a : b)).json(), first)
  }
})

test('unavailable personal allowance stops new scans without hiding the last receipt', async () => {
  const p = player()
  const { photo } = await sample()
  for (let i = 0; i < 5; i++) {
    const result = await p.request('observations', {
      ...(await p.put(photo)),
      instanceId: i === 4 ? p.instanceId : randomUUID(),
    })
    assert.partialDeepStrictEqual(await result.json(), { remaining: 4 - i })
  }
  assert.partialDeepStrictEqual(
    await (
      await p.request('observations', { ...(await p.put(photo)), instanceId: randomUUID() })
    ).json(),
    { code: 'exhausted' },
  )
  const state = await p.scanner()
  assert.partialDeepStrictEqual(state, {
    active: { remaining: 0 },
    restriction: 'exhausted',
    remaining: 0,
  })
  const midnight = new Date(state.resetAt)
  assert.equal(midnight.getUTCHours(), 15)
  assert.ok(midnight.getTime() > Date.now())
})

test('scan errors state whether to retry and identify the rejected submission', async () => {
  const p = player()
  const { upload } = await sample()
  const response = await p.request('observations', { ...upload, instanceId: p.instanceId })
  assert.deepEqual(await response.json(), {
    code: 'invalid_upload',
    retryable: false,
    submissionId: upload.submissionId,
  })
  const invalid = await p.request('uploads', { ...upload, bytes: 8388609 })
  assert.equal(invalid.status, 400)
  assert.equal((await invalid.json()).retryable, false)
})

test('a submission cannot be reassigned to another browser, even during concurrent acceptance', async () => {
  const p = player()
  const body = await p.put((await sample()).photo)
  const other = { ...body, instanceId: randomUUID() }
  const results = await Promise.all([body, other].map((input) => p.request('observations', input)))
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409])
  const loser = results[0]!.ok ? other : body
  assert.equal((await p.request('observations', loser)).status, 409)
  assert.equal((await p.scanner()).remaining, 4)
})

for (const personal of [true, false]) {
  test(
    personal
      ? 'two instances contest the last personal scan'
      : 'two players contest the last shared reservation',
    async (t) => {
      const dispatched: string[] = []
      const api = createApp(undefined, Date.now, async (id) => {
        dispatched.push(id)
      })
      const a = player(undefined, api)
      const b = player(personal ? a.id : undefined, api)
      const { photo } = await sample()
      if (personal) {
        for (let i = 0; i < 4; i++) {
          const res = await a.request('observations', {
            ...(await a.put(photo)),
            instanceId: randomUUID(),
          })
          assert.equal(res.status, 200)
        }
      } else {
        const limit = localSql('select daily_limit_micros from public.scan_policy')
        t.after(() => {
          localSql("update public.scan_policy set daily_limit_micros=:'limit'", { limit })
        })
        localSql(`update public.scan_policy set daily_limit_micros=reserve_micros+
        (select coalesce(sum(micros),0) from public.scan_reservations where budget_day=(now() at time zone 'UTC')::date)`)
      }
      dispatched.length = 0
      const left = await a.put(photo)
      const right = await b.put(photo)
      const results = await Promise.all([
        a.request('observations', left),
        b.request('observations', right),
      ])
      assert.deepEqual(results.map((r) => r.status).sort(), [200, 409])
      const accepted = await results.find((r) => r.ok)!.json()
      assert.deepEqual(dispatched, [accepted.id])
      const denied = await results.find((r) => !r.ok)!.json()
      assert.equal(denied.code, personal ? 'exhausted' : 'budget')
      assert.equal(
        localSql(
          `select count(*) from public.player_scans s
      join public.scan_reservations r on r.observation_id=s.id
      join public.scan_tasks t on t.observation_id=s.id
      where s.submission_id in (:'a',:'b')`,
          { a: left.submissionId, b: right.submissionId },
        ),
        '1',
      )
      assert.equal(
        (await (results[0]!.ok ? b : a).request('submissions/' + denied.submissionId)).status,
        404,
      )
    },
  )
}

async function acceptedScan() {
  const p = player()
  const body = await p.put((await sample()).photo)
  const { id } = await (await p.request('observations', body)).json()
  const path = 'observations/' + id + '?instanceId='
  const check = () => p.request(path + p.instanceId)
  return { p, id, path, check }
}

test('one location-free identification survives delivery races and polling, scoped to player and browser', async () => {
  const { p, id, path, check } = await acceptedScan()
  assert.deepEqual(await (await check()).json(), { id, stage: 'queued', identification: null })
  let calls = 0
  const run = () =>
    identifyScan(id, async (input) => {
      calls++
      assert.deepEqual(Object.keys(input).sort(), ['callId', 'maxOutputTokens', 'model', 'photo'])
      assert.equal(input.model, 'gemini-3.5-flash-lite')
      assert.equal(input.maxOutputTokens, 2048)
      assert.equal(input.callId, id + '/identification')
      assert.equal((await sharp(input.photo).metadata()).format, 'jpeg')
      assert.deepEqual(await (await check()).json(), { id, stage: 'identifying', identification: null })
      return { ...(await controlledIdentification(input)), scientificName: 'Felis silvestris catus' }
    })
  await Promise.all([run(), run()])
  await run()
  const response = await check()
  assert.match(response.headers.get('Cache-Control')!, /no-store/)
  const result = await response.json()
  assert.partialDeepStrictEqual(result, {
    id,
    stage: 'identified',
    identification: {
      commonName: { zh: '家猫', en: 'Domestic cat' },
      scientificName: 'Felis catus',
      traits: [
        { zh: '额头M形纹', en: 'M-shaped forehead stripes' },
        { zh: '白胸毛', en: 'White bib' },
      ],
    },
  })
  assert.match(result.identification.guide.zh, /额头/)
  assert.match(result.identification.guide.en, /forehead/)
  assert.deepEqual(await (await check()).json(), result)
  assert.equal(calls, 1)
  assert.equal((await player().request(path + p.instanceId)).status, 404)
  assert.equal((await p.request(path + randomUUID())).status, 404)
  localSql("update public.players set disabled=true where id=:'id'", { id: p.id })
  assert.equal((await check()).status, 401)
})

test('catalog conflicts, ambiguity, paused, unlisted and unknown never disclose a guide', async (t) => {
  async function verify(stage: string, change: object | null) {
    const { p, id, check } = await acceptedScan()
    await identifyScan(id, async (input) => {
      if (!change) throw new Error('unavailable')
      return { ...(await controlledIdentification(input)), ...change }
    })
    await identifyScan(id, controlledIdentification)
    assert.deepEqual(await (await check()).json(), { id, stage, identification: null })
    assert.equal((await p.scanner()).used, ['unconfirmed', 'outside'].includes(stage) ? 1 : 0)
  }
  await verify('unknown', null)
  await verify('unconfirmed', { sourceId: 'fixture:other' })
  await verify('unconfirmed', { scientificName: 'Other cat' })
  await verify('outside', { scientificName: 'Other cat', sourceId: 'fixture:other' })
  const vars = { paused: randomUUID(), other: randomUUID(), release: randomUUID() }
  const candidate = { sourceId: vars.paused, scientificName: 'Fixture ' + vars.paused }
  t.after(() => {
    localSql(
      `delete from public.scan_pauses where species_id=:'paused';
      delete from public.published_scan_species where species_id in (:'paused',:'other')`,
      vars,
    )
  })
  localSql(
    `insert into public.published_scan_species
    values(:'paused',:'release',array[:'paused'],'Fixture ' || :'paused','{}','家猫','Cat',true);
    insert into public.scan_pauses(species_id) values(:'paused')`,
    vars,
  )
  await verify('paused', candidate)
  localSql(
    `insert into public.published_scan_species
    values(:'other',:'release',array[:'other'],'Fixture ' || :'other',array['Fixture ' || :'paused'],'家猫','Cat',true)`,
    vars,
  )
  await verify('unconfirmed', candidate)
})

test('a late result cannot reopen a released observation', async () => {
  const { id, check } = await acceptedScan()
  await identifyScan(id, async (input) => {
    localSql("update public.player_scans set released_at=now() where id=:'id'", { id })
    return controlledIdentification(input)
  })
  assert.equal((await check()).status, 404)
  assert.equal(
    localSql(
      "select count(*) from public.scan_tasks where observation_id=:'id' and identification is not null",
      { id },
    ),
    '0',
  )
})

test('two sessions spend two remaining scans and restore only their own photo and task', async () => {
  const a = player()
  const b = player(a.id)
  const { photo } = await sample()
  for (let i = 0; i < 3; i++) {
    const res = await a.request('observations', { ...(await a.put(photo)), instanceId: randomUUID() })
    assert.equal(res.status, 200)
  }
  const left = await a.put(photo)
  const right = await b.put(await sharp(photo).flop().jpeg().toBuffer())
  const responses = await Promise.all([
    a.request('observations', left),
    b.request('observations', right),
  ])
  const receipts = await Promise.all(responses.map((response) => response.json()))
  assert.deepEqual(receipts.map((r) => r.remaining).sort(), [0, 1])
  assert.notEqual(receipts[0].id, receipts[1].id)
  for (const [i, device] of [a, b].entries()) {
    assert.partialDeepStrictEqual(await device.scanner(), {
      active: receipts[i],
      restriction: 'exhausted',
      used: 0,
      remaining: 0,
    })
    for (const suffix of ['', '/photo']) {
      const read = (id: string) =>
        device.request('observations/' + id + suffix + '?instanceId=' + device.instanceId)
      assert.equal((await read(receipts[i].id)).status, 200)
      assert.equal((await read(receipts[1 - i].id)).status, 404)
    }
  }
  const cleared = player(a.id)
  assert.partialDeepStrictEqual(await cleared.scanner(), { active: null, remaining: 0 })
  const other = player()
  const ownSlot = 'scanner?instanceId=' + a.instanceId
  assert.partialDeepStrictEqual(await (await other.request(ownSlot)).json(), {
    active: null,
    remaining: 5,
  })
  assert.equal((await other.request('submissions/' + left.submissionId)).status, 404)
})

test('free scans precede extra credits, which expire at the registered midnight', async () => {
  const p = player()
  const { photo } = await sample()
  localSql(
    `insert into public.scan_credits(player_id,game_day,source,source_id,quantity)
    select :'id', (now() at time zone time_zone)::date, 'manual', gen_random_uuid(), 3
    from public.players where id=:'id'`,
    { id: p.id },
  )
  const start = await p.scanner()
  assert.partialDeepStrictEqual(start, {
    allowance: 5,
    dailyRemaining: 5,
    extraRemaining: 3,
    remaining: 8,
  })
  for (let i = 1; i <= 6; i++) {
    const body = { ...(await p.put(photo)), instanceId: randomUUID() }
    const receipt = await (await p.request('observations', body)).json()
    assert.equal(receipt.remaining, 8 - i)
    assert.deepEqual(await (await p.request('observations', body)).json(), receipt)
    assert.partialDeepStrictEqual(await p.scanner(), {
      remaining: 8 - i,
      dailyRemaining: Math.max(0, 5 - i),
      extraRemaining: Math.min(3, 8 - i),
      used: 0,
    })
  }
  const atReset = player(
    p.id,
    createApp(undefined, () => Date.parse(start.resetAt)),
  )
  assert.partialDeepStrictEqual(await atReset.scanner(), {
    remaining: 5,
    dailyRemaining: 5,
    extraRemaining: 0,
    used: 0,
  })
})

test('the next game day begins at the first local midnight, including DST changes', () => {
  for (const [zone, instant, expected] of [
    ['America/Havana', '2026-10-31T22:00Z', '2026-11-01T04:00Z'],
    ['America/Havana', '2026-03-07T22:00Z', '2026-03-08T05:00Z'],
    ['America/Los_Angeles', '2026-11-01T07:15Z', '2026-11-02T08:00Z'],
    ['America/Los_Angeles', '2026-03-08T08:15Z', '2026-03-09T07:00Z'],
  ] as const) {
    const reset = localSql(
      `select public.scan_availability(gen_random_uuid(),:'zone',:'instant')->>'resetAt'`,
      { zone, instant },
    )
    assert.equal(Date.parse(reset), Date.parse(expected))
  }
})

test('a drawing claim issues one private pending card and keeps acquisition data without collection', async () => {
  const { p, id, check } = await acceptedScan()
  const photo = await (
    await p.request('observations/' + id + '/photo?instanceId=' + p.instanceId)
  ).arrayBuffer()
  const path = 'observations/' + id + '/illustration?instanceId='
  assert.equal((await p.request(path + p.instanceId)).status, 404)
  let calls = 0
  const run = () =>
    illustrateScan(id, async (input) => {
      calls++
      assert.deepEqual(Object.keys(input).sort(), ['callId', 'model', 'photo', 'prompt', 'size'])
      assert.deepEqual(Buffer.from(input.photo), Buffer.from(photo))
      assert.equal(input.model, 'gemini-nano-banana-3')
      assert.equal(input.size, 1024)
      assert.equal(input.callId, id + '/illustration')
      for (const part of [
        '07.1',
        'Felis catus',
        'hooked',
        'underwater swimming',
        'partially obstructed',
        'seated pose',
        'pale animals',
        'gripping a branch',
        'preserve pose',
        'natural head',
        'outlines',
        'direction of gaze',
      ])
        assert.ok(input.prompt.includes(part))
      assert.equal((await (await check()).json()).drawing, 'drawing')
      return controlledIllustration(privatePhotos().read)(input)
    })
  await run()
  assert.equal(calls, 0)
  await identifyScan(id, controlledIdentification)
  const identified = await (await check()).json()
  await Promise.all([run(), run()])
  await run()
  assert.equal(calls, 1)
  const progress = await (await check()).json()
  assert.deepEqual(progress.identification, identified.identification)
  assert.equal(progress.drawing, 'ready')
  const detail = 'observations/' + id + '/card?instanceId='
  const card = await (await p.request(detail + p.instanceId)).json()
  assert.equal(card.id, progress.cardId)
  assert.equal((await p.request(detail + randomUUID())).status, 404)
  assert.equal((await player().request(detail + p.instanceId)).status, 404)
  assert.equal(Date.parse(card.expiresAt) - Date.parse(card.createdAt), 1800000)
  assert.equal(card.rarity, 'common')
  assert.equal(card.nickname, 'Scout')
  assert.equal((await (await check()).json()).cardId, card.id)
  assert.partialDeepStrictEqual(await p.scanner(), { remaining: 4, used: 1, active: { id } })
  const response = await p.request(path + p.instanceId)
  assert.equal(response.status, 200)
  assert.match(response.headers.get('cache-control')!, /no-store/)
  assert.partialDeepStrictEqual(await sharp(await response.arrayBuffer()).metadata(), {
    format: 'png',
    width: 1024,
    height: 1024,
  })
  assert.equal((await p.request(path + randomUUID())).status, 404)
  assert.equal((await player().request(path + p.instanceId)).status, 404)
  assert.equal(
    localSql(
      `select count(*) from public.player_cards c join public.player_scans s on s.id=c.observation_id
    where s.id=:'id' and s.released_at is null and c.reward_version='xp-v1' and c.rarity='common'
    and c.illustration_key='illustrations/players/' || s.id::text
    and not has_table_privilege('authenticated','public.player_cards','select')
    and not has_function_privilege('anon','public.advance_illustration(uuid,text,text)','execute')`,
      { id },
    ),
    '1',
  )
  localSql("update public.player_scans set released_at=now() where id=:'id'", { id })
  assert.equal((await p.request(path + p.instanceId)).status, 404)
})

test('a pause during illustration, a released slot and an unreadable result all prevent issuance', async (t) => {
  const species = 'f883c440-473b-4983-80a0-c04a13095108'
  const clear = () => {
    localSql("delete from public.scan_pauses where species_id=:'species'", { species })
  }
  t.after(clear)
  const result = await sharp({ create: { width: 1024, height: 1024, channels: 3, background: 'black' } })
    .png()
    .toBuffer()
  for (const reason of ['paused', 'released', 'corrupt', 'timeout']) {
    const { id, check } = await acceptedScan()
    await identifyScan(id, controlledIdentification)
    let calls = 0
    const run = () =>
      illustrateScan(id, async () => {
        calls++
        if (reason === 'paused')
          localSql("insert into public.scan_pauses(species_id) values (:'species')", { species })
        if (reason === 'released')
          localSql("update public.player_scans set released_at=now() where id=:'id'", { id })
        if (reason === 'timeout') throw new Error('Unknown result')
        return reason === 'corrupt' ? result.subarray(0, 100) : result
      })
    await run()
    await run()
    assert.equal(calls, 1)
    assert.equal(
      localSql("select count(*) from public.player_cards where observation_id=:'id'", { id }),
      '0',
    )
    if (reason === 'released') assert.equal((await check()).status, 404)
    else if (reason === 'paused') {
      assert.deepEqual(await (await check()).json(), { id, stage: 'paused', identification: null })
      clear()
    } else assert.equal((await (await check()).json()).drawing, 'unknown')
  }
})

test('a broken published profile cannot start a pending deadline or trigger another paid attempt', async (t) => {
  const species = 'f883c440-473b-4983-80a0-c04a13095108'
  const profile = localSql(
    "select card_profile from public.published_scan_species where species_id=:'species'",
    { species },
  )
  const publish = (data: string) =>
    localSql(
      "update public.published_scan_species set card_profile=:'data' where species_id=:'species'",
      { species, data },
    )
  t.after(() => {
    publish(profile)
  })
  for (const invalid of [
    {},
    { ...JSON.parse(profile), stats: [1, 2, 3, 4, 5] },
    { ...JSON.parse(profile), stats: [0, 2, 3, 4, 5, 6] },
    { ...JSON.parse(profile), fact: { en: 'Fact' } },
  ]) {
    assert.equal(
      localSql("select public.valid_card_profile(:'invalid')", { invalid: JSON.stringify(invalid) }),
      'f',
    )
  }
  const { id, check, p } = await acceptedScan()
  await identifyScan(id, controlledIdentification)
  const draw = controlledIllustration(privatePhotos().read)
  let attempts = 0
  await illustrateScan(id, async (input) => {
    attempts++
    publish('{}')
    return draw(input)
  })
  publish(profile)
  await illustrateScan(id, async (input) => {
    attempts++
    return draw(input)
  })
  assert.equal(attempts, 1)
  assert.equal((await (await check()).json()).drawing, 'unknown')
  assert.equal((await p.request('observations/' + id + '/card?instanceId=' + p.instanceId)).status, 404)
  assert.equal((await p.scanner()).used, 0)
})

test('each no-card reason consumes once, frees the slot and exposes no private photo or guide', async () => {
  const p = player()
  const { photo } = await sample()
  const panda = { scientificName: 'Ailurus fulgens', commonName: { zh: '小熊猫', en: 'Red panda' } }
  const cat = await controlledIdentification({ photo })
  for (const [index, [reason, answer]] of (
    [
      ['no_animal', { clear: false, reason: 'no_animal' }],
      ['unclear', { clear: false }],
      ['unclear', { ...cat, subject: 'multiple' }],
      ['ambiguous', { ...cat, scientificName: 'Felis silvestris' }],
      ['outside', { ...cat, ...panda, sourceId: 'fixture:red-panda' }],
    ] as const
  ).entries()) {
    const upload = await p.put(photo)
    const receipt = await (await p.request('observations', upload)).json()
    const id = receipt.id
    const path = 'observations/' + id + '/result?instanceId='
    assert.equal((await p.request(path + p.instanceId)).status, 404)
    await identifyScan(id, async () => answer)
    await identifyScan(id, controlledIdentification)
    await illustrateScan(id, async () => {
      throw new Error('No art for a terminal result')
    })
    assert.deepEqual(await (await p.request(path + p.instanceId)).json(), {
      id,
      reason,
      settlement: 'used',
      species: reason === 'outside' ? panda : null,
    })
    assert.equal((await p.request(path + randomUUID())).status, 404)
    assert.equal((await player().request(path + p.instanceId)).status, 404)
    assert.equal(
      (await p.request('observations/' + id + '/photo?instanceId=' + p.instanceId)).status,
      404,
    )
    assert.deepEqual(await (await p.request('observations', upload)).json(), receipt)
    assert.partialDeepStrictEqual(await p.scanner(), {
      remaining: 4 - index,
      used: index + 1,
      active: null,
      resultId: id,
      restriction: index === 4 ? 'exhausted' : null,
    })
    assert.equal(
      localSql(
        `select count(*) from public.scan_tasks t join public.player_scans s on t.observation_id=s.id
     where s.id=:'id' and t.drawing is null and t.identification is null and s.released_at=t.settled_at
       and not exists(select from public.player_cards where observation_id=s.id)`,
        { id },
      ),
      '1',
    )
  }
})

for (const mode of ['free', 'extra', 'carryover'] as const)
  test(
    'a paused species returns exactly one ' + mode + ' credit despite duplicate delivery',
    async (t) => {
      const species = randomUUID()
      const name = 'Fixture ' + species
      const release = randomUUID()
      localSql(
        `insert into public.published_scan_species(species_id,release_id,source_ids,scientific_name,zh,en,collecting)
  values(:'species',:'release',array[:'species'],:'name','家猫','Domestic cat',false)`,
        { species, release, name },
      )
      t.after(() => {
        localSql("delete from public.published_scan_species where species_id=:'species'", { species })
      })
      const { p, id } = await acceptedScan()
      if (mode === 'carryover')
        localSql(
          "update public.player_scans set game_day=game_day-1,received_at=received_at-interval '1 day' where id=:'id'",
          { id },
        )
      if (mode === 'extra')
        localSql(
          `insert into public.scan_credits(player_id,game_day,source,source_id,quantity)
 select player_id,game_day,'manual',gen_random_uuid(),1 from public.player_scans where id=:'id';
 update public.player_scans set allowance_kind='extra' where id=:'id'`,
          { id },
        )
      const run = () =>
        identifyScan(id, async (input) => ({
          ...(await controlledIdentification(input)),
          scientificName: name,
          sourceId: species,
        }))
      await Promise.all([run(), run()])
      localSql(
        `select public.record_identification(:'id','{"clear":false}');
 update public.scan_tasks set stage='paused' where observation_id=:'id'`,
        { id },
      )
      const state = await p.scanner()
      assert.partialDeepStrictEqual(state, {
        active: null,
        resultId: id,
        remaining: mode === 'free' ? 5 : 6,
        dailyRemaining: 5,
        extraRemaining: mode === 'free' ? 0 : 1,
        used: 0,
      })
      const result = await p.request('observations/' + id + '/result?instanceId=' + p.instanceId)
      assert.deepEqual(await result.json(), {
        id,
        reason: 'paused',
        settlement: mode === 'carryover' ? 'carryover' : 'returned',
        species: { scientificName: name, commonName: { zh: '家猫', en: 'Domestic cat' } },
      })
      assert.equal(
        localSql(
          "select count(*) from public.scan_credits where source_id=:'id' and source='carryover'",
          { id },
        ),
        mode === 'carryover' ? '1' : '0',
      )
      assert.equal(
        localSql("select count(*) from public.scan_reservations where observation_id=:'id'", { id }),
        '1',
      )
      const next = player(
        p.id,
        createApp(undefined, () => Date.parse(state.resetAt)),
      )
      assert.partialDeepStrictEqual(await next.scanner(), {
        remaining: 5,
        extraRemaining: 0,
        active: null,
        resultId: null,
      })
    },
  )

test('empty provider replies stay unresolved, invalid external species names never reach the player', async () => {
  const cat = await controlledIdentification({ photo: Uint8Array.of(1) })
  for (const reply of [
    null,
    {},
    { error: 'unavailable' },
    { clear: false, error: 'timeout' },
    { ...cat, sourceId: 'outside', scientificName: '?' },
    { ...cat, sourceId: 'outside', scientificName: 'Unknown species' },
  ]) {
    const { p, id, check } = await acceptedScan()
    await identifyScan(id, async () => reply)
    const result = await p.request('observations/' + id + '/result?instanceId=' + p.instanceId)
    if (reply && 'scientificName' in reply) {
      assert.deepEqual(await result.json(), { id, reason: 'unclear', species: null, settlement: 'used' })
    } else {
      assert.deepEqual(await (await check()).json(), { id, stage: 'unknown', identification: null })
      assert.equal(result.status, 404)
      assert.partialDeepStrictEqual(await p.scanner(), {
        used: 0,
        remaining: 4,
        active: { id },
        resultId: null,
      })
    }
  }
})

const recovery: Recovery = {
  ...controlledReceipts,
  active: async () => false,
  resume: async (task) => {
    await identifyScan(task, identifyFixture)
    await illustrateScan(task, illustrateFixture)
  },
}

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
  await reconcileFee(id, refs[0]!, services)
  assert.equal(balance(), '60000|60000|f')
  await Promise.all(refs.map((ref) => reconcileFee(id, ref, services)))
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
  // The provider finally returns the existing result. No identification is purchased.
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
  const late: Recovery = {
    ...recovery,
    invoice: async () => ({ amount: 1800, provider: 'mock', units: { tokens: 110 } }),
  }
  await Promise.all([
    reconcileFee(id, ref, late),
    reconcileFee(id, ref, late),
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
  await reconcileFee(id, ref, {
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

async function readyCard(p = player()) {
  const { id: observation } = await (
    await p.request('observations', await p.put((await sample()).photo))
  ).json()
  await identifyScan(observation, controlledIdentification)
  await illustrateScan(observation, controlledIllustration(privatePhotos().read))
  const { id, expiresAt } = await (
    await p.request('observations/' + observation + '/card?instanceId=' + p.instanceId)
  ).json()
  assert.ok(id)
  const key = { requestId: randomUUID(), instanceId: p.instanceId }
  const path = 'cards/' + id
  const save = (requestId: string = key.requestId) => p.request(path + '/save', { ...key, requestId })
  const decision = () => p.request(path + '?' + new URLSearchParams(key))
  const discard = (requestId: string = key.requestId) =>
    p.request(path + '/discard', { ...key, requestId, confirmed: true })
  return { id, observation, expiresAt, key, save, decision, discard, p, path }
}

test('manual save exposes one private receipt, one lit entry and 60 XP even after replay', async () => {
  const { p, id, path, observation, key, save, decision } = await readyCard()
  const stranger = player()
  const other = player(p.id)
  const art = path + '/illustration'
  assert.equal((await p.request(art)).status, 404)
  assert.equal((await stranger.request(path + '/save', key)).status, 404)
  assert.equal(
    (await other.request(path + '/save', { ...key, instanceId: other.instanceId })).status,
    404,
  )
  assert.equal((await p.request(path + '/save', { ...key, xp: 600 })).status, 400)
  assert.partialDeepStrictEqual(await (await decision()).json(), {
    status: 'pending',
    receipt: null,
    original: false,
  })
  assert.equal((await p.scanner()).unread, false)
  const [first, retry] = await Promise.all([save(), save()])
  assert.equal(first.status, 200)
  const body = await first.json()
  assert.match(first.headers.get('cache-control')!, /no-store/)
  assert.deepEqual(await retry.json(), body)
  assert.deepEqual(await (await decision()).json(), body)
  assert.deepEqual(await (await save(randomUUID())).json(), { ...body, original: false })
  assert.partialDeepStrictEqual(body, {
    id,
    original: true,
    status: 'collected',
    receipt: {
      method: 'manual',
      dailyXp: 10,
      firstXp: 50,
      totalXp: 60,
      level: 1,
      progress: 60,
      levelUp: false,
      copies: 1,
      collectedSpecies: 1,
    },
  })
  assert.partialDeepStrictEqual(await p.scanner(), { active: null, used: 1, remaining: 4, unread: true })
  assert.equal((await other.scanner()).unread, true)
  assert.equal((await other.request(art)).status, 200)
  assert.equal((await stranger.request(art)).status, 404)
  assert.equal((await stranger.request(path + '?' + new URLSearchParams(key))).status, 404)
  assert.equal(
    (await p.request('observations/' + observation + '/photo?instanceId=' + p.instanceId)).status,
    404,
  )
  assert.equal(
    localSql(
      `select card_count,cover_id=:'id',unread_count,category_id,discovered_at=collected_at,
    (select sum(xp) from public.xp_events where card_id=:'id'),
    (select count(*) from public.collection_events where card_id=:'id'),
    (select count(*) from public.exploration_days where player_id=:'owner')
    from public.dex_entries e join public.first_discoveries d using(player_id,species_id)
    join public.card_collections c using(player_id,species_id,card_id)
    where e.player_id=:'owner' and read_at is null`,
      { owner: p.id, id },
    ),
    '1|t|1|mammals|t|60|1|1',
  )
  const next = await readyCard(p)
  assert.equal((await next.save(key.requestId)).status, 409)
  assert.equal((await (await next.decision()).json()).status, 'pending')
  assert.equal(
    localSql(`select not has_function_privilege('authenticated','public.card_decision(uuid,text,uuid,uuid,uuid,boolean)','execute')
    and not has_table_privilege('anon','public.card_collections','select')
    and not has_table_privilege('authenticated','public.xp_events','insert')`),
    't',
  )
})

test('a collection outbox fault rolls back all rewards, the dex, unread and camera release', async () => {
  const { id, p, save, decision, observation } = await readyCard()
  const name = 'test_fault_' + id.replaceAll('-', '')
  localSql(
    `alter table public.collection_events add constraint ${name} check(card_id<>:'id') not valid`,
    { id },
  )
  try {
    assert.equal((await save()).status, 503)
    assert.equal((await (await decision()).json()).status, 'pending')
    assert.partialDeepStrictEqual(await p.scanner(), { active: { id: observation }, unread: false })
    for (const table of [
      'card_collections',
      'dex_entries',
      'player_growth',
      'xp_events',
      'first_discoveries',
      'exploration_days',
      'save_requests',
    ]) {
      assert.equal(
        localSql(`select count(*) from public.${table} where player_id=:'owner'`, { owner: p.id }),
        '0',
        table,
      )
    }
  } finally {
    localSql(`alter table public.collection_events drop constraint ${name}`)
  }
  assert.equal((await (await save()).json()).receipt.totalXp, 60)
})

test('earlier automatic deadline beats a manual save, and two same-day cats share a single award', async () => {
  const a = await readyCard()
  const b = await readyCard(player(a.p.id))
  localSql(
    `update public.player_cards set created_at=now()-interval '30 minutes',expires_at=now() where id=:'id'`,
    { id: a.id },
  )
  const manual = await (await b.save()).json()
  const automatic = await (await a.save()).json()
  assert.partialDeepStrictEqual(manual, {
    original: true,
    receipt: { method: 'manual', copies: 2, dailyXp: 0, firstXp: 0, totalXp: 60 },
  })
  assert.partialDeepStrictEqual(automatic, {
    original: false,
    receipt: { method: 'automatic', copies: 1, dailyXp: 10, firstXp: 50, totalXp: 60 },
  })
  assert.equal(automatic.receipt.collectedAt, automatic.expiresAt)
  assert.equal(
    localSql(
      `select card_count,unread_count,cover_id=:'id',total_xp,streak,longest
    from public.dex_entries join public.player_growth using(player_id) where player_id=:'owner'`,
      { id: b.id, owner: a.p.id },
    ),
    '2|2|t|60|1|1',
  )
})

test('simultaneous manual saves serialize per player and report a combined first discovery and level', async () => {
  const a = await readyCard()
  const b = await readyCard(player(a.p.id))
  localSql(`insert into public.player_growth(player_id,total_xp,progress) values(:'id',90,90)`, {
    id: a.p.id,
  })
  const values = await Promise.all(
    [a.save(), b.save()].map(async (r) => (await (await r).json()).receipt),
  )
  values.sort((x, y) => x.copies - y.copies)
  assert.partialDeepStrictEqual(values[0], {
    firstXp: 50,
    dailyXp: 10,
    levelUp: true,
    level: 2,
    progress: 50,
    totalXp: 150,
  })
  assert.partialDeepStrictEqual(values[1], {
    firstXp: 0,
    dailyXp: 0,
    levelUp: false,
    level: 2,
    progress: 50,
    totalXp: 150,
  })
  assert.equal((await a.p.scanner()).active, null)
  assert.equal((await b.p.scanner()).active, null)
})

test('exactly at the deadline automatic settlement wins, and delayed processing uses the earlier catalog', async (t) => {
  const { id, p, save } = await readyCard()
  const vars = { id, owner: p.id, species: 'f883c440-473b-4983-80a0-c04a13095108' }
  // Inject the exact decision instant only inside this rolled-back service transaction.
  assert.equal(
    localSql(
      `begin;
    select public.apply_collection(:'owner',c,'Asia/Tokyo',c.expires_at)
      from public.player_cards c where id=:'id' for update;
    select method,processed_at=collected_at from public.card_collections where card_id=:'id';
    rollback`,
      vars,
    ),
    'automatic|t',
  )
  t.after(() => {
    localSql(
      `delete from public.scan_pauses where species_id=:'species';
      update public.published_scan_species set category_id='mammals' where species_id=:'species'`,
      vars,
    )
  })
  localSql(
    `begin;
    update public.published_scan_species set category_id='changed' where species_id=:'species';
    -- The deadline falls between the two writes of one unpublished revision.
    with cutoff as (select clock_timestamp() as instant)
    update public.player_cards set created_at=instant-interval '30 minutes',expires_at=instant
      from cutoff where id=:'id';
    insert into public.scan_pauses(species_id) values(:'species');
    commit`,
    vars,
  )
  const { receipt } = await (await save()).json()
  assert.partialDeepStrictEqual(receipt, { method: 'automatic', collectedSpecies: 1, nextLevelXp: 100 })
  assert.equal(
    localSql("select category_id from public.first_discoveries where card_id=:'id'", vars),
    'mammals',
  )
  assert.partialDeepStrictEqual(await p.scanner(), { returning: true, collectedToday: 1, unread: true })
})

async function offlineTick(expected = 200) {
  const token = randomUUID()
  const previous = process.env.SCAN_RECOVERY_SECRET
  process.env.SCAN_RECOVERY_SECRET = token
  const tick = (secret: string) =>
    app.request('/internal/scan-recovery', {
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

test('a missed collection tick settles in deadline order across Tokyo midnight without a session or visit', async () => {
  const p = player()
  const older = await readyCard(p)
  const later = await readyCard(player(p.id))
  const vars = { owner: p.id, older: older.id, later: later.id }
  // Monday 23:29 -> Monday 23:59. Monday 23:50 -> Tuesday 00:20.
  localSql(
    `begin;
    update public.player_cards set created_at=case when id=:'older'
      then '2026-12-14 23:29+09'::timestamptz else '2026-12-14 23:50+09' end,
      expires_at=case when id=:'older' then '2026-12-14 23:59+09'::timestamptz
      else '2026-12-15 00:20+09' end where id in (:'older',:'later');
    update public.player_scans s set received_at=c.created_at-interval '5 minutes',
      game_day='2026-12-14' from public.player_cards c where c.observation_id=s.id and s.player_id=:'owner';
    delete from public.player_sessions where player_id=:'owner';
    commit;`,
    vars,
  )
  await offlineTick()
  await offlineTick()
  assert.equal(
    localSql(
      `select s.game_day,c.game_day,c.method,c.collected_at=p.expires_at,c.processed_at>p.expires_at,
      c.receipt->>'dailyXp',c.receipt->>'firstXp',c.read_at is null
    from public.card_collections c join public.player_cards p on c.card_id=p.id
    join public.player_scans s on s.id=p.observation_id
    where s.player_id=:'owner' and s.released_at is not null order by c.collected_at`,
      vars,
    ),
    '2026-12-14|2026-12-14|automatic|t|t|10|50|t\n2026-12-14|2026-12-15|automatic|t|t|10|0|t',
  )
  assert.equal(
    localSql(
      `select total_xp,streak,longest,card_count,unread_count,cover_id=:'later',
    (select count(*) from public.player_sessions where player_id=:'owner')
    from public.player_growth join public.dex_entries using(player_id) where player_id=:'owner'`,
      vars,
    ),
    '70|2|2|2|2|t|0',
  )
  assert.equal((await older.save()).status, 401)
  const visitor = player(p.id)
  assert.partialDeepStrictEqual(await visitor.scanner(), { active: null, unread: true })
  const dex = await (await visitor.request('dex')).json()
  assert.partialDeepStrictEqual(dex.entries[0], { coverId: later.id, unread: true, copies: 2 })
  assert.equal((await visitor.scanner()).unread, true)
  const stranger = await (await player().request('dex')).json()
  assert.equal(stranger.unread, false)
  assert.equal(
    stranger.entries.some((e: { commonName: unknown; coverId: unknown }) => e.commonName || e.coverId),
    false,
  )
})

test('minute 29 remains pending, the scheduler processes disabled accounts and never touches session activity', async () => {
  const { id, observation, p, decision } = await readyCard()
  const vars = { id, owner: p.id }
  localSql(
    `update public.player_cards set created_at=now()-interval '29 minutes',expires_at=now()+interval '1 minute'
    where id=:'id'`,
    vars,
  )
  const pending = await (await decision()).json()
  await offlineTick()
  assert.equal((await (await decision()).json()).expiresAt, pending.expiresAt)
  assert.equal((await p.scanner()).active.id, observation)
  assert.equal((await (await p.request('dex')).json()).unread, false)
  const active = () =>
    localSql("select active_at from public.player_sessions where player_id=:'owner'", vars)
  const time = active()
  localSql(
    `update public.player_cards set created_at=now()-interval '30 minutes',expires_at=now() where id=:'id'`,
    vars,
  )
  await offlineTick()
  assert.equal(active(), time)
  assert.equal(
    localSql("select method from public.card_collections where card_id=:'id'", vars),
    'automatic',
  )
  const b = await readyCard()
  localSql(
    `update public.players set disabled=true where id=:'owner';
    update public.player_cards set created_at=now()-interval '30 minutes',expires_at=now() where id=:'id'`,
    { id: b.id, owner: b.p.id },
  )
  await offlineTick()
  assert.equal(
    localSql("select count(*) from public.card_collections where card_id=:'id'", { id: b.id }),
    '1',
  )
  assert.equal((await b.p.request('dex')).status, 401)
})

test('automatic tick racing a manual save never doubles a same-species first reward or cover', async () => {
  const a = await readyCard()
  const b = await readyCard(player(a.p.id))
  localSql(
    "update public.player_cards set created_at=now()-interval '30 minutes',expires_at=now() where id=:'id'",
    { id: a.id },
  )
  const [manual] = await Promise.all([b.save(), offlineTick()])
  assert.partialDeepStrictEqual(await manual.json(), {
    original: true,
    receipt: { method: 'manual', dailyXp: 0, firstXp: 0, copies: 2 },
  })
  assert.partialDeepStrictEqual(await (await a.save()).json(), {
    original: false,
    currentCopies: 2,
    receipt: { method: 'automatic', dailyXp: 10, firstXp: 50, copies: 1 },
  })
  assert.equal(
    localSql(
      `select card_count,unread_count,total_xp,cover_id=:'later',
    (select count(*) from public.xp_events where player_id=:'owner')
    from public.dex_entries join public.player_growth using(player_id) where player_id=:'owner'`,
      { owner: a.p.id, later: b.id },
    ),
    '2|2|60|t|2',
  )
})

test('returning to the scanner or Dex catches up an overdue card even before a missed tick runs', async () => {
  for (const screen of ['scanner', 'dex']) {
    const { p, id } = await readyCard()
    localSql(
      "update public.player_cards set created_at=now()-interval '30 minutes',expires_at=now() where id=:'id'",
      { id },
    )
    const response = screen === 'scanner' ? await p.scanner() : await (await p.request('dex')).json()
    assert.equal(response.unread, true)
    assert.equal((await p.scanner()).active, null)
    assert.equal(
      localSql(
        "select count(*) from public.card_collections where card_id=:'id' and method='automatic'",
        { id },
      ),
      '1',
    )
  }
  assert.equal(
    localSql(`select not has_function_privilege('anon','public.collect_due(uuid)','execute')
    and not has_function_privilege('authenticated','public.dex_page(uuid,text,text)','execute')`),
    't',
  )
})

test('an invalid reward snapshot defers only its owner and can be retried without duplicating the healthy account', async (t) => {
  const a = await readyCard()
  const b = await readyCard()
  const vars = { a: a.id, b: b.id }
  t.after(() => {
    localSql("update public.player_cards set reward_version='xp-v1' where id=:'a'", vars)
  })
  localSql(
    `update public.player_cards set created_at=now()-interval '31 minutes',
     expires_at=now()-interval '1 minute' where id in (:'a',:'b');
     update public.player_cards set reward_version='invalid' where id=:'a'`,
    vars,
  )
  const first = await offlineTick(503)
  assert.equal(first.errors, 1)
  assert.equal(
    localSql("select card_id=:'b' from public.card_collections where card_id in (:'a',:'b')", vars),
    't',
  )
  assert.equal(
    localSql("select retry_collection_at>now() from public.player_cards where id=:'a'", vars),
    't',
  )
  localSql(
    "update public.player_cards set reward_version='xp-v1',retry_collection_at=now() where id=:'a'",
    vars,
  )
  await offlineTick()
  assert.equal(
    localSql(`select count(*),sum(xp) from public.xp_events where card_id in (:'a',:'b')`, vars),
    '4|120',
  )
})

test('Dex separates paused holdings and replaces an obsolete cursor after a collection or catalog change', async (t) => {
  const { p, id } = await readyCard()
  const prefix = randomUUID()
  const species = 'f883c440-473b-4983-80a0-c04a13095108'
  const vars = { id, prefix, species }
  t.after(() => {
    localSql(
      `delete from public.scan_pauses where species_id=:'species';
      delete from public.published_scan_species where species_id like :'prefix'||'%'`,
      vars,
    )
  })
  localSql(
    `insert into public.published_scan_species(species_id,release_id,source_ids,scientific_name,zh,en,collecting,rarity)
    select :'prefix'||n,gen_random_uuid(),array[:'prefix'||n], 'Fixture '||n,'匿名','Private',true,'rare'
    from generate_series(1,35)n`,
    vars,
  )
  const first = await (await p.request('dex')).json()
  assert.equal(first.entries.length, 30)
  assert.ok(first.next)
  const next = () => p.request('dex?after=' + first.next)
  const second = await (await next()).json()
  assert.equal(second.restart, false)
  assert.equal(second.entries.length, 6)
  assert.ok(!JSON.stringify(first).includes('Private'))
  localSql(
    "update public.published_scan_species set category_id='fish' where species_id=:'prefix'||'1'",
    vars,
  )
  assert.equal((await (await next()).json()).restart, true)
  const changed = await (await p.request('dex')).json()
  assert.equal((await (await p.request('dex?sort=ovr&after=' + changed.next)).json()).restart, true)
  localSql(
    "update public.player_cards set created_at=now()-interval '30 minutes',expires_at=now() where id=:'id'",
    vars,
  )
  const updated = await (await next()).json()
  assert.equal(updated.restart, true)
  assert.partialDeepStrictEqual(updated.entries[0], { coverId: id, unread: true })
  localSql("insert into public.scan_pauses(species_id) values (:'species')", vars)
  const open = await (await p.request('dex?after=' + updated.next)).json()
  assert.partialDeepStrictEqual(open, {
    section: 'open',
    order: 'recent',
    restart: true,
    collectedSpecies: 0,
    pausedSpecies: 1,
    openSpecies: 35,
  })
  assert.ok(!JSON.stringify(open.entries).includes(id))
  const paused = await (await p.request('dex?section=paused')).json()
  assert.equal(paused.entries.length, 1)
  assert.partialDeepStrictEqual(paused.entries[0], { coverId: id, unread: true, available: false })
})

test('discard revokes all access, removes stored content once and preserves quota and billing', async () => {
  const { p, id: observation } = await acceptedScan()
  await recovery.resume(observation)
  const path = 'observations/' + observation + '/'
  const query = '?instanceId=' + p.instanceId
  const { id } = await (await p.request(path + 'card' + query)).json()
  const key = { instanceId: p.instanceId, requestId: randomUUID() }
  const discard = () => p.request('cards/' + id + '/discard', { ...key, confirmed: true })
  const { data: scan } = await admin
    .from('player_scans')
    .select('photo_key,submission_id,upload_sha256,upload_bytes')
    .eq('id', observation)
    .single()
    .throwOnError()
  const keys = [
    scan.photo_key,
    'illustrations/players/' + observation,
    'incoming/players/' + p.id + '/' + scan.submission_id + '/' + scan.upload_sha256,
    'fixtures/receipts/' + observation + '/identification',
    'fixtures/receipts/' + observation + '/illustration',
  ]
  for (const name of keys) assert.ok(await privatePhotos().find(name))
  const oldBytes = await privatePhotos().read(keys[1]!)
  const body = { submissionId: scan.submission_id, sha256: scan.upload_sha256, bytes: scan.upload_bytes }
  assert.equal((await p.request('uploads', body)).status, 409)
  assert.equal((await p.request('cards/' + id + '/discard', key)).status, 400)
  assert.equal((await p.request('cards/' + id + '/discard', { ...key, confirmed: false })).status, 400)
  assert.equal(
    (await player().request('cards/' + id + '/discard', { ...key, confirmed: true })).status,
    404,
  )
  assert.equal(
    (await p.request('cards/' + id + '/discard', { ...key, instanceId: randomUUID(), confirmed: true }))
      .status,
    404,
  )
  const [a, b] = await Promise.all([discard(), discard()])
  assert.equal(a.status, 200)
  const result = await a.json()
  assert.partialDeepStrictEqual(result, { id, status: 'discarded', receipt: null })
  assert.ok(result.discardedAt)
  assert.deepEqual(await b.json(), result)
  assert.deepEqual(
    await (await p.request('cards/' + id + '?' + new URLSearchParams(key))).json(),
    result,
  )
  for (const asset of ['card', 'photo', 'illustration'])
    assert.equal((await p.request(path + asset + query)).status, 404)
  assert.equal((await p.request('cards/' + id + '/illustration')).status, 404)
  assert.equal((await p.request('cards/' + id + '/save', key)).status, 409)
  await assert.rejects(saveIllustration(observation, oldBytes), /Discarded scan/)
  await reportCall(observation, observation + '/illustration', 'saved')
  await recovery.resume(observation)
  await offlineTick()
  for (const name of keys) assert.equal(await privatePhotos().find(name), null)
  assert.partialDeepStrictEqual(await p.scanner(), {
    remaining: 4,
    used: 1,
    active: null,
    unread: false,
    collectedToday: 0,
  })
  assert.equal(
    localSql(
      `select stage,identification is null,micros,reconciled_at is not null,
      (select count(*) from public.player_growth where player_id=:'owner'),
      (select count(*) from public.card_operations where card_id=:'card')
    from public.scan_tasks join public.scan_reservations using(observation_id) where observation_id=:'id'`,
      { owner: p.id, id: observation, card: id },
    ),
    'discarded|t|51000|t|0|1',
  )
  const next = await readyCard(p)
  assert.equal((await next.discard(key.requestId)).status, 409)
  assert.equal((await (await next.decision()).json()).status, 'pending')
})

test('discard retries a failed storage cleanup without reopening a released card', async () => {
  const { p, id, discard, observation } = await readyCard()
  const path = localSql("select photo_key from public.player_scans where id=:'id'", { id: observation })
  const prior = process.env.R2_SECRET_ACCESS_KEY
  try {
    process.env.R2_SECRET_ACCESS_KEY = 'invalid-fixture-key'
    const result = await discard()
    assert.equal(result.status, 200)
    assert.equal((await result.json()).status, 'discarded')
  } finally {
    process.env.R2_SECRET_ACCESS_KEY = prior
  }
  assert.ok(await privatePhotos().find(path))
  assert.equal(
    (await p.request('observations/' + observation + '/photo?instanceId=' + p.instanceId)).status,
    404,
  )
  localSql(
    `update public.player_scans set received_at=now()-interval '6 minutes' where id=:'observation';
    update public.card_discards set cleanup_at=now() where card_id=:'id'`,
    { observation, id },
  )
  await offlineTick()
  assert.equal(await privatePhotos().find(path), null)
  assert.equal(
    localSql("select cleaned_at is not null from public.card_discards where card_id=:'id'", { id }),
    't',
  )
})

test('a stale discard never deletes either a manual or an automatic collection', async () => {
  for (const expired of [false, true]) {
    const { p, id, discard, save, path, decision } = await readyCard()
    if (expired)
      localSql(
        "update public.player_cards set created_at=now()-interval '30 minutes',expires_at=now() where id=:'id'",
        { id },
      )
    else await save(randomUUID())
    const result = await (await discard()).json()
    assert.partialDeepStrictEqual(result, {
      status: 'collected',
      original: false,
      receipt: { method: expired ? 'automatic' : 'manual', totalXp: 60 },
    })
    assert.deepEqual(await (await discard()).json(), result)
    assert.deepEqual(await (await decision()).json(), result)
    assert.equal((await p.request(path + '/illustration')).status, 200)
    assert.equal(localSql("select count(*) from public.card_discards where card_id=:'id'", { id }), '0')
  }
})

test('a manual save racing discard leaves one durable disposition', async () => {
  const { id, p, save, discard } = await readyCard()
  const [d, s] = await Promise.all([discard(), save(randomUUID())])
  const result = await d.json()
  assert.ok(['collected', 'discarded'].includes(result.status))
  const collected = result.status === 'collected'
  assert.equal(s.status, 200)
  if (!collected) assert.deepEqual(await s.json(), result)
  assert.deepEqual(await (await discard()).json(), result)
  assert.equal(
    localSql(
      `select (select count(*) from public.card_discards where card_id=:'id')+
    (select count(*) from public.card_collections where card_id=:'id')`,
      { id },
    ),
    '1',
  )
  assert.partialDeepStrictEqual(await p.scanner(), {
    remaining: 4,
    used: 1,
    active: null,
    unread: collected,
  })
  assert.equal(
    localSql(`select not has_table_privilege('authenticated','public.card_discards','select')
    and not has_function_privilege('anon','public.pending_decision(uuid,text,uuid,uuid,uuid,text)','execute')
    and not has_function_privilege('authenticated','public.claim_discard_cleanup(uuid)','execute')`),
    't',
  )
})

test('save and discard cannot reuse a request ID for a different card in either direction', async () => {
  const a = await readyCard()
  const saved = await (await a.save()).json()
  assert.equal((await a.discard()).status, 409)
  const b = await readyCard(a.p)
  assert.equal((await b.discard(a.key.requestId)).status, 409)
  assert.deepEqual(await (await a.decision()).json(), saved)
  assert.equal((await (await b.decision()).json()).status, 'pending')
  const discarded = await (await b.discard()).json()
  const lateSave = randomUUID()
  assert.deepEqual(await (await b.save(lateSave)).json(), discarded)
  const c = await readyCard(a.p)
  assert.equal((await c.save(lateSave)).status, 409)
  assert.equal((await c.save(b.key.requestId)).status, 409)
  assert.deepEqual(await (await b.decision()).json(), discarded)
  assert.equal((await (await c.decision()).json()).status, 'pending')
})

async function growth(p: ReturnType<typeof player>) {
  const reply = await p.request('growth')
  assert.equal(reply.status, 200)
  return reply.json()
}

test('growth summary starts empty and accounts for 190 XP, three species, four cards and five scans', async () => {
  const p = player()
  const empty = await growth(p)
  assert.partialDeepStrictEqual(empty, {
    level: 1,
    progress: 0,
    totalXp: 0,
    nextLevelXp: 100,
    streak: 0,
    longest: 0,
    cards: 0,
    species: 0,
    rare: 0,
    unread: false,
  })
  assert.equal(empty.days.length, 7)
  assert.ok(empty.days.every((day: { explored: boolean }) => !day.explored))
  assert.equal((await app.request('/v1/player/growth')).status, 401)
  for (const [species, tier, points] of [
    ['cat', 'common', 60],
    ['cat', 'common', 0],
    ['dog', 'common', 60],
    ['bird', 'uncommon', 70],
  ] as const) {
    const card = await readyCard(p)
    localSql("update public.player_cards set species_id=:'species',rarity=:'tier' where id=:'id'", {
      id: card.id,
      species,
      tier,
    })
    const { receipt } = await (await card.save()).json()
    assert.equal(receipt.dailyXp + receipt.firstXp, points)
    assert.equal(receipt.levelUp, species === 'dog')
  }
  const { id } = await (await p.request('observations', await p.put((await sample()).photo))).json()
  await identifyScan(id, async () => ({ clear: false, reason: 'no_animal' }))
  assert.partialDeepStrictEqual(await growth(p), {
    totalXp: 190,
    level: 2,
    progress: 90,
    nextLevelXp: 200,
    streak: 1,
    longest: 1,
    species: 3,
    cards: 4,
    rare: 0,
    dailyRemaining: 0,
    unread: true,
  })
  assert.equal((await growth(player())).totalXp, 0)
  assert.equal(
    localSql(
      "select not has_function_privilege('anon','public.growth_summary(uuid,timestamptz)','execute') and not has_function_privilege('authenticated','public.growth_summary(uuid,timestamptz)','execute')",
    ),
    't',
  )
})

test('growth rewards match the five acquisition tiers, with carryover across levels', async () => {
  const p = player()
  const rules = (await growth(p)).rewards
  for (const [tier, daily] of Object.entries({
    common: 10,
    uncommon: 20,
    rare: 40,
    epic: 80,
    legendary: 150,
  })) {
    const card = await readyCard(p)
    localSql("update public.player_cards set species_id=:'tier',rarity=:'tier' where id=:'id'", {
      id: card.id,
      tier,
    })
    const { receipt } = await (await card.save()).json()
    assert.equal(receipt.dailyXp, daily)
    assert.equal(rules[tier], daily)
    assert.equal(rules.first, 50)
    assert.equal(receipt.firstXp, rules.first)
  }
  assert.partialDeepStrictEqual(await growth(p), {
    totalXp: 550,
    level: 3,
    progress: 250,
    nextLevelXp: 300,
    species: 5,
    rare: 3,
    cards: 5,
    streak: 1,
    longest: 1,
  })
})

test('growth history uses account dates across short and long DST days and preserves the best after a gap', async () => {
  for (const [start, first, second, reset, after] of [
    ['2026-03-07', '2026-03-08T07:59Z', '2026-03-08T08:00Z', '2026-03-09T07:00Z', '2026-03-10T07:00Z'],
    ['2026-10-31', '2026-11-01T06:59Z', '2026-11-01T07:00Z', '2026-11-02T08:00Z', '2026-11-03T08:00Z'],
  ] as const) {
    const p = player()
    localSql("update public.players set time_zone='America/Los_Angeles' where id=:'id'", { id: p.id })
    const at = (instant: string) =>
      growth(
        player(
          p.id,
          createApp(undefined, () => Date.parse(instant)),
        ),
      )
    async function collect(instant: string) {
      const { id } = await readyCard(p)
      localSql(
        `update public.player_cards set created_at=:'instant'::timestamptz-interval '30 minutes',expires_at=:'instant' where id=:'id';
        select public.apply_collection(:'owner',c,'America/Los_Angeles',c.expires_at) from public.player_cards c where id=:'id'`,
        { id, owner: p.id, instant },
      )
    }
    await collect(first)
    await collect(second)
    const day = await at(second)
    assert.equal(Date.parse(day.resetAt), Date.parse(reset))
    assert.equal(day.days[5].date, start)
    assert.deepEqual(
      day.days.map((d: { explored: boolean }) => d.explored),
      [false, false, false, false, false, true, true],
    )
    assert.partialDeepStrictEqual(day, { streak: 2, longest: 2, totalXp: 70, cards: 2, species: 1 })
    assert.equal((await at(reset)).streak, 2)
    assert.equal((await at(after)).streak, 0)
    await collect(after)
    const restarted = await at(after)
    assert.partialDeepStrictEqual(restarted, { streak: 1, longest: 2, totalXp: 80 })
    assert.deepEqual(
      restarted.days.map((d: { explored: boolean }) => d.explored),
      [false, false, false, true, true, false, true],
    )
  }
})

test('growth summary checks the current player and admission without extending idle sessions', async () => {
  const p = player()
  const vars = { id: p.id }
  localSql(
    "update public.player_sessions set active_at=now()-interval '29 days' where player_id=:'id'",
    vars,
  )
  assert.equal((await p.request('growth', undefined, randomUUID())).status, 403)
  assert.equal((await p.request('growth')).status, 200)
  assert.equal(
    localSql(
      "select active_at < now()-interval '28 days' from public.player_sessions where player_id=:'id'",
      vars,
    ),
    't',
  )
  localSql(
    "update public.player_sessions set active_at=now()-interval '30 days' where player_id=:'id'",
    vars,
  )
  assert.equal((await p.request('growth')).status, 401)
  const removed = player()
  localSql("delete from public.player_admissions where email=:'email'", {
    email: removed.id + '@example.test',
  })
  assert.equal((await removed.request('growth')).status, 401)
})

test('Dex filters and individual reads preserve both dog cards, the cat and the latest cover after a rebuild', async (t) => {
  const p = player()
  const dog = randomUUID()
  const vars = { dog, owner: p.id }
  localSql(
    `insert into public.published_scan_species(species_id,release_id,source_ids,scientific_name,zh,en,collecting,rarity,category_id,card_profile)
    select :'dog',gen_random_uuid(),array[:'dog'],'Canis familiaris','家犬','Domestic Dog',true,'rare','mammals',
      jsonb_set(card_profile,'{stats}','[10,10,10,10,10,10]') from public.published_scan_species where 'fixture:cat'=any(source_ids)`,
    vars,
  )
  t.after(() => {
    localSql("delete from public.published_scan_species where species_id=:'dog'", vars)
  })
  async function collect(trait: string) {
    const card = await readyCard(p)
    if (trait !== 'Cat')
      localSql(
        `update public.player_cards set species_id=:'dog' where id=:'id';
      update public.scan_tasks set identification=jsonb_set(identification,'{traits,0,en}',to_jsonb(:'trait'::text)) where observation_id=:'task'`,
        { dog, trait, id: card.id, task: card.observation },
      )
    await card.save()
    return card.id
  }
  const golden = await collect('Golden retriever')
  const corgi = await collect('Corgi')
  const cat = await collect('Cat')
  const list = async (filters = '') => (await p.request('dex?' + filters)).json()
  const all = await list()
  assert.equal(all.collectedSpecies, 2)
  assert.deepEqual(
    all.entries.map((e: { coverId: string }) => e.coverId),
    [cat, corgi],
  )
  const dogs = all.entries[1]
  assert.partialDeepStrictEqual(dogs, { copies: 2, rarity: 'rare', unread: true })
  assert.deepEqual((await list('collection=collected&category=mammals&rarity=rare&q=DoG')).entries, [
    dogs,
  ])
  assert.equal((await list('q=' + encodeURIComponent('家犬'))).entries.length, 1)
  assert.equal((await list('sort=rarity')).entries[0].coverId, corgi)
  assert.equal((await list('sort=ovr')).entries[0].coverId, cat)
  assert.equal((await list('collection=undiscovered')).entries.length, 0)
  assert.equal((await p.request('dex?sort=invalid')).status, 400)
  const path = 'dex/' + dogs.key + '/cards'
  const latest = await (await p.request(path)).json()
  assert.partialDeepStrictEqual(latest, {
    id: corgi,
    position: 1,
    copies: 2,
    next: golden,
    rarity: 'common',
    stats: [10, 10, 10, 10, 10, 10],
    identification: { commonName: { en: 'Domestic Dog' } },
  })
  assert.equal(latest.identification.traits[0].en, 'Corgi')
  const older = await (await p.request(path + '?cardId=' + golden)).json()
  assert.equal(older.identification.traits[0].en, 'Golden retriever')
  assert.equal(older.position, 2)
  assert.equal((await p.request(path + '?cardId=' + cat)).status, 404)
  const other = player()
  assert.equal((await other.request(path)).status, 404)
  for (const action of ['illustration', 'original']) {
    const image = 'cards/' + corgi + '/' + action
    assert.equal((await other.request(image)).status, 404)
    assert.equal((await p.request(image)).status, 200)
  }
  const read = (id: string) => p.request('cards/' + id + '/read', {})
  assert.equal((await other.request('cards/' + corgi + '/read', {})).status, 404)
  const count = () =>
    localSql(
      "select unread_count from public.dex_entries where player_id=:'owner' and species_id=:'dog'",
      vars,
    )
  assert.equal(count(), '2')
  const results = await Promise.all([read(corgi), read(corgi)])
  for (const result of results) assert.equal(result.status, 200)
  assert.equal(count(), '1')
  assert.equal((await list()).entries[1].unread, true)
  localSql(
    `delete from public.dex_entries where player_id=:'owner'; select public.rebuild_dex(:'owner');select public.rebuild_dex(:'owner')`,
    vars,
  )
  assert.equal(count(), '1')
  assert.deepEqual((await list()).entries, all.entries)
  await read(golden)
  assert.equal((await list()).entries[1].unread, false)
  assert.equal((await p.scanner()).unread, true)
  await read(cat)
  assert.equal((await p.scanner()).unread, false)
  assert.equal((await list()).unread, false)
  assert.equal(
    localSql("select not has_function_privilege('authenticated','public.rebuild_dex(uuid)','execute')"),
    't',
  )
})

test('Dex anonymous search never locates a silhouette by name or leaks an unsafe clue', async (t) => {
  const p = player()
  const hidden = randomUUID()
  t.after(() => {
    localSql("delete from public.published_scan_species where species_id=:'hidden'", { hidden })
  })
  localSql(
    `insert into public.published_scan_species(species_id,release_id,source_ids,scientific_name,zh,en,collecting,rarity,category_id,card_profile)
    select :'hidden',gen_random_uuid(),array['secret:ref'],'Example avis','金雕','Golden eagle',true,'epic','birds',
      card_profile||'{"clue":{"zh":"金雕","en":"A golden eagle"}}'::jsonb from public.published_scan_species where 'fixture:cat'=any(source_ids)`,
    { hidden },
  )
  const query = 'dex?category=birds&collection=undiscovered&rarity=epic'
  const result = await (await p.request(query)).json()
  assert.equal(result.entries.length, 1)
  assert.partialDeepStrictEqual(result.entries[0], {
    silhouette: 'bird',
    rarity: 'epic',
    commonName: null,
    coverId: null,
    unread: false,
    copies: 0,
  })
  assert.ok(!JSON.stringify(result).includes(hidden))
  assert.doesNotMatch(JSON.stringify(result), /eagle|金雕|Example avis|secret:ref/i)
  for (const name of ['金雕', 'eagle', 'Example avis', '%', '_']) {
    assert.deepEqual(
      (await (await p.request(query + '&q=' + encodeURIComponent(name))).json()).entries,
      [],
    )
  }
  assert.equal((await p.request('dex/' + result.entries[0].key + '/cards')).status, 404)
})

test('card detail binds private assets to the session, current card and browser without new calls', async () => {
  const { p, id, observation, save } = await readyCard()
  const other = player()
  const before = 'observations/' + observation
  const query = '?instanceId=' + p.instanceId
  const stored = 'cards/' + id
  const calls = () =>
    localSql(
      "select string_agg(step,',' order by step) from public.scan_calls where observation_id=:'id'",
      { id: observation },
    )
  assert.equal(calls(), 'identification,illustration')
  for (const source of ['photo', 'illustration']) {
    const path = before + '/' + source
    assert.equal((await other.request(path + query)).status, 404)
    assert.equal((await p.request(path + '?instanceId=' + randomUUID())).status, 404)
    const asset = await p.request(path + query)
    assert.equal(asset.status, 200)
    assert.equal(asset.headers.get('cache-control'), 'private, no-store')
    assert.equal(
      (await p.request(stored + '/' + (source === 'photo' ? 'original' : source))).status,
      404,
    )
  }
  const activeCheck = before + '/photo' + query + '&verify=1'
  const savedCheck = stored + '/original?verify=1'
  async function passiveAccess(url: string) {
    localSql(
      "update public.player_sessions set active_at=now()-interval '1 day' where player_id=:'id'",
      { id: p.id },
    )
    const check = await p.request(url)
    assert.equal(check.status, 204)
    assert.equal(await check.text(), '')
    assert.equal(check.headers.get('cache-control'), 'private, no-store')
    assert.equal((await other.request(url)).status, 404)
    assert.equal(
      localSql(
        "select active_at<now()-interval '23 hours' from public.player_sessions where player_id=:'id'",
        { id: p.id },
      ),
      't',
    )
  }
  await passiveAccess(activeCheck)
  assert.equal((await p.request(savedCheck)).status, 404)
  const identity = (await (await p.request(before + query)).json()).identification
  await save()
  await passiveAccess(savedCheck)
  assert.equal((await p.request(activeCheck)).status, 404)
  const grid = await (await p.request('dex')).json()
  const slot = 'dex/' + grid.entries[0].key + '/cards'
  for (let i = 0; i < 2; i++) {
    const detail = await (await p.request(slot)).json()
    assert.equal(detail.id, id)
    assert.deepEqual(detail.identification.guide, identity.guide)
    assert.deepEqual(detail.identification.traits, identity.traits)
    assert.deepEqual(detail.stats, [58, 62, 44, 86, 65, 70])
    const original = await p.request(stored + '/original')
    assert.equal(original.status, 200)
    assert.equal(original.headers.get('cache-control'), 'private, no-store')
    assert.equal(original.headers.get('content-type'), 'image/jpeg')
    assert.equal((await p.request(stored + '/illustration')).status, 200)
  }
  for (const source of ['photo', 'illustration', 'card']) {
    assert.equal((await p.request(before + '/' + source + query)).status, 404)
  }
  assert.equal((await other.request(slot)).status, 404)
  localSql("update public.players set disabled=true where id=:'owner'", { owner: p.id })
  for (const path of [slot, stored + '/original', stored + '/illustration', activeCheck, savedCheck])
    assert.equal((await p.request(path)).status, 401)
  assert.equal(calls(), 'identification,illustration')
})

test('profile editing allows duplicate names and updates only the current owner and card credits', async () => {
  const { p, id, save } = await readyCard()
  await save()
  const other = player()
  const rename = { nickname: '  River  ' }
  for (const account of [p, other]) {
    const response = await account.request('profile', rename)
    assert.equal(response.status, 200)
    assert.equal((await response.json()).nickname, 'River')
  }
  assert.equal((await p.request('profile', { nickname: 'Fox' }, other.id)).status, 403)
  assert.equal((await p.request('profile', { nickname: '  ' })).status, 400)
  assert.equal(
    (await p.request('profile', { nickname: 'A', email: 'example@example.test' })).status,
    400,
  )
  await p.request('profile', { nickname: '林间' })
  assert.equal((await (await other.request('profile')).json()).nickname, 'River')
  const result = await (await p.request('profile?section=cards')).json()
  assert.equal(result.cards.length, 1)
  assert.equal(result.cards[0].id, id)
  const card = await (await p.request('dex/' + result.cards[0].speciesId + '/cards')).json()
  assert.equal(card.nickname, '林间')
  assert.equal((await (await p.request('growth')).json()).totalXp, 60)
})

test('profile avatar is a private independent copy of an owned collection, never a supplied image', async () => {
  const { id, p, observation, save } = await readyCard()
  const other = player()
  const choice = { avatar: { cardId: id } }
  assert.equal((await p.request('profile', choice)).status, 404)
  await save()
  for (const avatar of [
    { url: 'https://example.test/photo.png' },
    { official: 'custom' },
    { cardId: id, photo: true },
    { cardId: id, official: 'fox' },
  ]) {
    assert.equal((await p.request('profile', { avatar })).status, 400)
  }
  assert.equal((await other.request('profile', choice)).status, 404)
  const result = await p.request('profile', choice)
  assert.equal(result.status, 200)
  const change = await result.json()
  assert.partialDeepStrictEqual(change.avatar, { cardId: id })
  const asset = 'profile/avatar/' + change.avatar.version
  const response = await p.request(asset)
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('cache-control'), 'private, no-store')
  const bytes = Buffer.from(await response.arrayBuffer())
  assert.equal((await sharp(bytes).metadata()).width, 256)
  assert.equal((await other.request(asset)).status, 404)
  await privatePhotos().discard('illustrations/players/' + observation)
  assert.equal((await p.request('cards/' + id + '/illustration')).status, 404)
  assert.ok(bytes.equals(Buffer.from(await (await p.request(asset)).arrayBuffer())))
  const next = await p.request('profile', { avatar: { official: 'rabbit' } })
  assert.equal(next.status, 200)
  assert.deepEqual((await next.json()).avatar, { official: 'rabbit' })
  assert.equal((await p.request(asset)).status, 404)
  assert.equal(await privatePhotos().find('avatars/players/' + p.id + '/' + change.avatar.version), null)
  assert.equal(
    localSql(
      "select not has_table_privilege('authenticated','public.player_avatars','select') and not has_function_privilege('anon','public.set_player_profile(uuid,text,text,text,uuid)','execute')",
    ),
    't',
  )
})

test('profile rare list uses the acquired tier of each individual even for a paused or reclassified species', async (t) => {
  const p = player()
  const species = 'f883c440-473b-4983-80a0-c04a13095108'
  t.after(() => {
    localSql(
      "delete from public.scan_pauses where species_id=:'species';update public.published_scan_species set rarity='common' where species_id=:'species'",
      { species },
    )
  })
  const ids = []
  for (const rarity of ['epic', 'legendary', 'rare', 'common']) {
    const { id, save } = await readyCard(p)
    localSql("update public.player_cards set rarity=:'rarity' where id=:'id'", { id, rarity })
    await save()
    ids.unshift(id)
  }
  localSql(
    "update public.published_scan_species set rarity='uncommon' where species_id=:'species';insert into public.scan_pauses(species_id) values(:'species')",
    { species },
  )
  const { cards, total } = await (await p.request('profile?section=rare')).json()
  assert.equal(total, 3)
  assert.deepEqual(
    cards.map((c: { rarity: string }) => c.rarity),
    ['rare', 'legendary', 'epic'],
  )
  assert.deepEqual(
    cards.map((c: { id: string }) => c.id),
    ids.slice(1),
  )
  assert.partialDeepStrictEqual(await growth(p), { species: 1, rare: 3, cards: 4 })
  const path = 'dex/' + cards[0].speciesId + '/cards?cardId=' + cards[0].id
  assert.partialDeepStrictEqual(await (await p.request(path)).json(), {
    rarity: 'rare',
    position: 2,
    copies: 4,
  })
  assert.equal((await (await player().request('profile?section=rare')).json()).total, 0)
})

const discovery = { latitude: 43.12345, longitude: -122.0321 }
const pointCount = (id: string) =>
  localSql("select count(*) from public.discovery_locations where observation_id=:'id'", { id })

test('discovery point is private, immutable on replay and retained only for the collected individual', async () => {
  const p = player()
  const body = await p.put((await sample()).photo)
  for (const extra of [
    { discovery: { ...discovery, latitude: 91 } },
    { discovery: { ...discovery, longitude: -181 } },
    { discovery: { ...discovery, address: 'no' } },
    { discovery, region: 'California' },
    { discovery, consented: true },
  ]) {
    const bad = await p.request('observations', { ...body, ...extra })
    assert.equal(bad.status, 400)
    assert.doesNotMatch(await bad.text(), /43.12345|California/)
  }
  const accepted = await (await p.request('observations', { ...body, discovery })).json()
  const { id } = accepted
  assert.ok(id)
  assert.equal(accepted.discovery, undefined)
  assert.deepEqual(
    await (
      await p.request('observations', { ...body, discovery: { latitude: 0, longitude: 0 } })
    ).json(),
    accepted,
  )
  assert.doesNotMatch(JSON.stringify(await p.scanner()), /43.12345|discovery/)
  await identifyScan(id, async (input) => {
    assert.deepEqual(Object.keys(input).sort(), ['callId', 'maxOutputTokens', 'model', 'photo'])
    return controlledIdentification(input)
  })
  await illustrateScan(id, controlledIllustration(privatePhotos().read))
  const path = 'observations/' + id + '/card?instanceId='
  const detail = await p.request(path + p.instanceId)
  const card = await detail.json()
  assert.deepEqual(card.discovery, discovery)
  assert.match(detail.headers.get('Cache-Control')!, /no-store/)
  assert.equal((await p.request(path + randomUUID())).status, 404)
  assert.equal((await player().request(path + p.instanceId)).status, 404)
  const save = await p.request('cards/' + card.id + '/save', {
    instanceId: p.instanceId,
    requestId: randomUUID(),
  })
  assert.equal(save.status, 200)
  assert.doesNotMatch(await save.text(), /43.12345|discovery/)
  const dex = await (await p.request('dex')).json()
  assert.doesNotMatch(JSON.stringify(dex), /43.12345|discovery/)
  const collected = 'dex/' + dex.entries[0].key + '/cards?cardId=' + card.id
  assert.deepEqual((await (await p.request(collected)).json()).discovery, discovery)
  assert.equal((await player().request(collected)).status, 404)
  const next = await p.put((await sample()).photo)
  const { id: second } = await (await p.request('observations', next)).json()
  assert.ok(second)
  await p.request('observations', { ...next, discovery })
  assert.equal(pointCount(second), '0')
  assert.equal(
    localSql(`select not has_table_privilege('anon','public.discovery_locations','select')
    and not has_table_privilege('authenticated','public.discovery_locations','select')
    and not has_function_privilege('authenticated','public.receive_located_scan(uuid,text,uuid,uuid,text,integer,text,double precision,double precision)','execute')`),
    't',
  )
})

test('regional assistance checks separate authorization, scope, boundary, subject and visual support', async (t) => {
  const p = player()
  const body = await p.put((await sample()).photo)
  const { id } = await (await p.request('observations', { ...body, discovery })).json()
  assert.ok(id)
  const species = randomUUID()
  localSql(
    `insert into public.published_scan_species(species_id,release_id,source_ids,scientific_name,zh,en,collecting,rarity,category_id,card_profile)
    select :'species',gen_random_uuid(),array[:'species'],'Fixture orientalis','模拟东鸟','Eastern bird',true,'common','birds',card_profile
      from public.published_scan_species where 'fixture:cat'=any(source_ids)`,
    { species },
  )
  t.after(() => {
    localSql("delete from public.published_scan_species where species_id=:'species'", { species })
  })
  const answer = (sourceId: string, scientificName: string) => ({
    clear: true,
    subject: 'single',
    sourceId,
    scientificName,
    evidence: ['white wing stripe'],
    guide: { zh: '翅膀上有白色条纹。', en: 'See the white wing stripe?' },
    traits: [{ zh: '白色翼斑', en: 'White wing patch' }],
  })
  const a = { answer: answer('west', 'Fixture occidentalis'), visualSupport: 1 }
  const b = { answer: answer(species, 'Fixture orientalis'), visualSupport: 1 }
  const tie = { clear: false, context: 'wild', alternatives: [a, b] }
  let conversions = 0
  const grant = {
    observationId: id,
    informed: true,
    consented: true,
    verified: true,
    areas: (fix: typeof discovery) => {
      conversions++
      assert.deepEqual(fix, discovery)
      return ['US-OR']
    },
    wildRanges: new Map([
      ['west', ['US-CA']],
      [species, ['US-OR']],
    ]),
  }
  for (const missing of [
    { informed: false },
    { consented: false },
    { verified: false },
    { observationId: randomUUID() },
  ])
    assert.equal(await regionalSelection(id, tie, { ...grant, ...missing }), tie)
  for (const context of ['pet', 'held', 'captive', 'transported', 'packaged', 'unknown']) {
    const input = { ...tie, context }
    assert.equal(await regionalSelection(id, input, grant), input)
  }
  assert.equal(conversions, 0)
  for (const codes of [
    [],
    ['US', 'CA'],
    ['CA-BC', 'US-OR'],
    ['US-CA', 'unknown'],
    ['street'],
    ['US-CA', 'US-OR'],
  ])
    assert.equal(await regionalSelection(id, tie, { ...grant, areas: () => codes }), tie)
  assert.equal(
    await regionalSelection(id, tie, {
      ...grant,
      areas: () => {
        throw Error('unavailable')
      },
    }),
    tie,
  )
  const country = { ...grant, areas: () => ['US-CA', 'US-OR'] }
  assert.equal(
    await regionalSelection(id, tie, {
      ...country,
      wildRanges: new Map([
        ['west', ['US']],
        [species, ['US-OR']],
      ]),
    }),
    tie,
  )
  assert.deepEqual(
    await regionalSelection(id, tie, {
      ...country,
      wildRanges: new Map([
        ['west', ['CA']],
        [species, ['US-OR']],
      ]),
    }),
    b.answer,
  )
  assert.deepEqual(await regionalSelection(id, tie, { ...grant, areas: () => ['US-CA'] }), a.answer)
  for (const replacement of [
    { ...a, visualSupport: 2 },
    { ...a, answer: { ...a.answer, evidence: [' '] } },
    b,
  ]) {
    const input = { ...tie, alternatives: [replacement, b] }
    assert.equal(await regionalSelection(id, input, grant), input)
  }
  let checked = false
  await identifyScan(
    id,
    async (input) => {
      // The model has already produced its guide and labels before comparison.
      assert.deepEqual(Object.keys(input).sort(), ['callId', 'maxOutputTokens', 'model', 'photo'])
      checked = true
      return tie
    },
    grant,
  )
  assert.ok(checked)
  let prompt = ''
  await illustrateScan(id, async (input) => {
    prompt = input.prompt
    assert.deepEqual(Object.keys(input).sort(), ['callId', 'model', 'photo', 'prompt', 'size'])
    return controlledIllustration(privatePhotos().read)(input)
  })
  assert.ok(prompt)
  const status = await (await p.request('observations/' + id + '?instanceId=' + p.instanceId)).json()
  assert.equal(status.identification.scientificName, 'Fixture orientalis')
  assert.doesNotMatch(prompt + JSON.stringify(status), /43\.12345|Oregon|US-OR|region|discovery/i)
  const result = await p.request('cards/' + status.cardId + '/discard', {
    confirmed: true,
    instanceId: p.instanceId,
    requestId: randomUUID(),
  })
  assert.equal(result.status, 200)
  assert.equal(pointCount(id), '0')
  assert.equal(await regionalSelection(id, tie, grant), tie)
})

test('terminal rejection clears the discovery point while keeping the original receipt', async () => {
  const p = player()
  const body = await p.put((await sample()).photo)
  const receipt = await (await p.request('observations', { ...body, discovery })).json()
  assert.equal(pointCount(receipt.id), '1')
  await identifyScan(receipt.id, async () => ({ clear: false, reason: 'no_animal' }))
  assert.equal(pointCount(receipt.id), '0')
  assert.deepEqual(await (await p.request('observations', { ...body, discovery })).json(), receipt)
  assert.equal(pointCount(receipt.id), '0')
})

test('concurrent discovery points cannot mix or overwrite coordinates on the winning submission', async () => {
  const p = player()
  const body = await p.put((await sample()).photo)
  const other = { latitude: 0, longitude: 180 }
  const [a, b] = await Promise.all(
    [discovery, other].map(async (fix) =>
      (await p.request('observations', { ...body, discovery: fix })).json(),
    ),
  )
  assert.ok(a.id)
  assert.deepEqual(a, b)
  const point = async () =>
    (
      await admin
        .from('discovery_locations')
        .select('latitude,longitude')
        .eq('observation_id', a.id)
        .single()
        .throwOnError()
    ).data
  const saved = await point()
  assert.deepEqual(saved, saved.latitude === 0 ? other : discovery)
  await p.request('observations', { ...body, discovery: { latitude: 0, longitude: 0 } })
  assert.deepEqual(await point(), saved)
  assert.equal((await p.scanner()).remaining, 4)
})

test('discovery point reads recheck disposition and session after intervening requests', async () => {
  const p = player()
  for (const action of ['discard', 'signout']) {
    const { id } = await (
      await p.request('observations', { ...(await p.put((await sample()).photo)), discovery })
    ).json()
    await identifyScan(id, controlledIdentification)
    await illustrateScan(id, controlledIllustration(privatePhotos().read))
    const detail = 'observations/' + id + '/card?instanceId=' + p.instanceId
    const card = await (await p.request(detail)).json()
    assert.deepEqual(card.discovery, discovery)
    const key = { requestId: randomUUID(), instanceId: p.instanceId }
    const path = 'cards/' + card.id
    if (action === 'discard') {
      const response = await beforeReply(
        '/rest/v1/published_scan_species',
        async () => p.request(detail),
        async () => {
          const discard = () => p.request(path + '/discard', { ...key, confirmed: true })
          const first = await discard()
          assert.equal(first.status, 200)
          const replay = await discard()
          assert.equal(replay.status, 200)
          assert.deepEqual(await replay.json(), await first.json())
        },
      )
      assert.equal(response.status, 404)
    } else {
      assert.equal((await p.request(path + '/save', key)).status, 200)
      const dex = await (await p.request('dex')).json()
      const response = await beforeReply(
        '/rest/v1/rpc/dex_card',
        async () => p.request('dex/' + dex.entries[0].key + '/cards'),
        async () => {
          localSql("delete from public.player_sessions where player_id=:'id'", { id: p.id })
        },
      )
      assert.equal(response.status, 401)
    }
  }
})

test('pending and collected maps use only the published range revision and degrade independently', async (t) => {
  const { p, id, observation, save } = await readyCard()
  const species = 'f883c440-473b-4983-80a0-c04a13095108'
  const profile = localSql(
    "select card_profile from public.published_scan_species where species_id=:'species'",
    { species },
  )
  const publish = (data: string) =>
    localSql(
      "update public.published_scan_species set card_profile=:'data' where species_id=:'species'",
      { species, data },
    )
  t.after(() => {
    publish(profile)
  })
  const triangle = (a: number[], b: number[], c: number[], end = a) => ({
    type: 'MultiPolygon',
    coordinates: [[[a, b, c, end]]],
  })
  const area = {
    type: 'Feature',
    properties: {
      source: { zh: '测试来源', en: 'Test atlas' },
      precision: { zh: '预测示意', en: 'Predicted overview' },
    },
    geometry: triangle([0, 0], [10, 0], [0, 10]),
  }
  async function revision(feature: unknown, corrupt = false) {
    const body = JSON.stringify(feature)
    const digest = createHash('sha256').update(body).digest('hex')
    const key = '/ranges/' + digest + '.geojson'
    const url = catalogBucket + key
    const upload = await seedStorage.fetch(url, { method: 'PUT', body: corrupt ? '{}' : body })
    assert.ok(upload.ok)
    t.after(async () => {
      await seedStorage.fetch(url, { method: 'DELETE' })
    })
    publish(JSON.stringify({ ...JSON.parse(profile), rangeDigest: digest }))
    return key
  }
  const path = 'observations/' + observation + '/card?instanceId=' + p.instanceId
  const read = async (url: string) => {
    const response = await p.request(url)
    assert.equal(response.status, 200)
    const card = await response.json()
    assert.equal(card.id, id)
    assert.equal(card.discovery, null)
    assert.equal(card.rangeDigest, undefined)
    return card.range
  }
  const key = await revision(area)
  assert.deepEqual(await read(path), area)
  const privateCopy = bucket + key
  assert.ok((await storage.fetch(privateCopy, { method: 'PUT', body: JSON.stringify(area) })).ok)
  t.after(async () => {
    await storage.fetch(privateCopy, { method: 'DELETE' })
  })
  const secret = process.env.CATALOG_R2_SECRET_ACCESS_KEY!
  try {
    delete process.env.CATALOG_R2_SECRET_ACCESS_KEY
    assert.equal(await read(path), undefined)
    process.env.CATALOG_R2_SECRET_ACCESS_KEY = 'invalid-local-signature'
    assert.equal(await read(path), undefined)
    process.env.CATALOG_R2_SECRET_ACCESS_KEY = secret
    process.env.CATALOG_R2_BUCKET_URL = bucket!
    assert.equal(await read(path), undefined)
  } finally {
    process.env.CATALOG_R2_SECRET_ACCESS_KEY = secret
    process.env.CATALOG_R2_BUCKET_URL = catalogBucket!
  }
  assert.equal((await save()).status, 200)
  const dex = await (await p.request('dex')).json()
  const collected = 'dex/' + dex.entries[0].key + '/cards?cardId=' + id
  assert.deepEqual(await read(collected), area)
  assert.equal((await player().request(collected)).status, 404)
  assert.ok((await seedStorage.fetch(catalogBucket + key, { method: 'DELETE' })).ok)
  assert.equal(await read(collected), undefined)
  for (const malformed of [
    { ...area, properties: { ...area.properties, source: { en: ' ', zh: '测试' } } },
    { ...area, geometry: triangle([0, 0], [10, 0], [0, 10], [2, 2]) },
    { ...area, geometry: triangle([0, 0], [10, 0], [0, 91]) },
    { ...area, geometry: triangle([0, 0], [5, 5], [10, 10]) },
    { ...area, geometry: triangle([-179, 0], [179, 0], [179, 5]) },
  ]) {
    await revision(malformed)
    assert.equal(await read(collected), undefined)
  }
  await revision(area, true)
  assert.equal(await read(collected), undefined)
  publish(profile)
  assert.equal(await read(collected), undefined)
})
