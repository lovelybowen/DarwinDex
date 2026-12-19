import { cleanPrivateAssets } from '../../../apps/api/src/modules/retention/index.js'
import sharp from 'sharp'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { test } from 'node:test'
import { createApp } from '../../../apps/api/src/app.js'
import { privatePhotos } from '../../../apps/api/src/infrastructure/photos.js'
import { admin, bucket, localSql, reference, sample, storage } from '../../fixtures/services.js'
import { player } from '../../fixtures/player.js'

test('temporary player upload leaves the game-day balance and browser slot untouched', async () => {
  const p = player()
  const body = await p.put((await sample()).photo)
  assert.partialDeepStrictEqual(await p.scanner(), { remaining: 5, active: null })
  assert.equal((await p.request('submissions/' + body.submissionId)).status, 404)
  const key = privatePhotos().incomingKey('players/' + p.id, body)
  localSql(
    "update public.private_cleanup set due_at='2021-01-01T00:00:30Z'::timestamptz+interval '22 hours' where player_id=:'owner'",
    { owner: p.id },
  )
  assert.equal(
    localSql(
      `begin;
    insert into public.private_cleanup(kind,objects,due_at,retry_at,attempts)
      select 'staged',array['synthetic/'||i], '2020-01-01Z','2021-01-03Z',1 from generate_series(1,50) i;
    select count(*) from public.claim_private_cleanup('2021-01-03Z') where player_id=:'owner';
    rollback;`,
      { owner: p.id },
    ),
    '1',
  )
  await cleanPrivateAssets(admin, '2021-01-01T22:00:00Z')
  assert.ok(await privatePhotos().find(key))
  const prior = process.env.R2_SECRET_ACCESS_KEY
  try {
    process.env.R2_SECRET_ACCESS_KEY = 'invalid-fixture-key'
    assert.equal(await cleanPrivateAssets(admin, '2021-01-01T23:00:00Z'), 1)
  } finally {
    process.env.R2_SECRET_ACCESS_KEY = prior
  }
  assert.ok(await privatePhotos().find(key))
  localSql(
    `insert into public.private_cleanup(kind,asset_id,objects,due_at)
    select 'staged',:'owner',array['synthetic/'||:'owner'||'/'||i],'2021-01-01T22:30:00Z'
    from generate_series(1,100) i`,
    { owner: p.id },
  )
  await cleanPrivateAssets(admin, '2021-01-02T00:00:00Z')
  assert.equal(
    localSql(
      `select count(*) from public.private_cleanup where asset_id=:'owner'
    and attempts=1 and cleaned_at='2021-01-02T00:00:00Z'`,
      { owner: p.id },
    ),
    '100',
  )
  assert.equal(await privatePhotos().find(key), null)
  assert.equal(
    localSql(`select not has_function_privilege('anon','public.claim_private_cleanup(timestamptz)','execute')
    and not has_function_privilege('authenticated','public.prepare_private_cleanup(timestamptz)','execute')
    and not has_table_privilege('authenticated','public.private_cleanup','select')`),
    't',
  )
})

test('concurrent submissions return one immutable receipt, charge and task', async () => {
  const p = player()
  const body = await p.put((await sample()).photo)
  localSql("delete from public.private_cleanup where player_id=:'owner' and kind='upload'", {
    owner: p.id,
  })
  const legacy = 'photos/players/' + p.id + '/' + randomUUID()
  assert.equal(
    localSql(
      `begin;
    select public.receive_scan(player_id,token_hash,:'browser',:'submission',:'sha',:'size',:'key')->>'photoKey'
      from public.player_sessions where player_id=:'owner';
    rollback;`,
      {
        owner: p.id,
        browser: p.instanceId,
        submission: body.submissionId,
        sha: body.sha256,
        size: String(body.bytes),
        key: legacy,
      },
    ),
    legacy,
  )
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
  assert.equal(
    localSql(
      `select count(*) from public.private_cleanup
    where kind='upload' and player_id=:'owner' and objects[1]=:'incoming'
      and due_at=:'received'::timestamptz+interval '22 hours'`,
      {
        owner: p.id,
        incoming: privatePhotos().incomingKey('players/' + p.id, body),
        received: original.receivedAt,
      },
    ),
    '1',
  )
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
    if (i === 1)
      assert.partialDeepStrictEqual(await (await p.request('growth')).json(), {
        dailyRemaining: 4,
        extraRemaining: 3,
        today: { scans: 1, used: 0, returned: 0 },
      })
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

test('private storage failure leaves the submission uncharged and retryable', async (t) => {
  const p = player()
  const body = await p.put((await sample()).photo)
  const original = globalThis.fetch
  const storage = t.mock.method(globalThis, 'fetch', async (...args: Parameters<typeof fetch>) => {
    const [input] = args
    if (input instanceof Request && input.method === 'PUT' && input.url.includes('/photos/players/'))
      return new Response(null, { status: 403 })
    return original(...args)
  })
  const failed = await p.request('observations', body)
  storage.mock.restore()
  assert.equal(failed.status, 503)
  assert.deepEqual(await failed.json(), {
    code: 'unavailable',
    retryable: true,
    submissionId: body.submissionId,
  })
  assert.equal((await p.request('submissions/' + body.submissionId)).status, 404)
  assert.partialDeepStrictEqual(await p.scanner(), { remaining: 5, active: null })
  assert.equal((await p.request('observations', body)).status, 200)
})

test('dispatch sees committed reservations and replay retries only a missing workflow', async () => {
  const attempts: string[] = []
  const api = createApp(undefined, Date.now, async (id) => {
    const committed = localSql(
      `select observation_id from public.scan_tasks join public.scan_reservations using(observation_id)
       where observation_id=:'id'`,
      { id },
    )
    attempts.push(committed)
    if (attempts.length === 1) throw new Error('Interrupted dispatch')
    localSql("update public.scan_tasks set workflow_id='started' where observation_id=:'id'", { id })
  })
  const p = player(undefined, api)
  const body = await p.put((await sample()).photo)
  const send = () => p.request('observations', body)
  const accepted = await send()
  assert.equal(accepted.status, 200)
  const receipt = await accepted.json()
  assert.deepEqual(attempts, [receipt.id])
  assert.deepEqual(await (await send()).json(), receipt)
  assert.deepEqual(await (await send()).json(), receipt)
  assert.deepEqual(attempts, [receipt.id, receipt.id])
  assert.equal((await p.scanner()).remaining, 4)
})

for (const located of [false, true]) {
  const rpc = located ? 'receive_located_scan' : 'receive_scan'
  const discovery = located ? { latitude: 43.12345, longitude: -122.0321 } : undefined

  for (const fault of ['disconnect', 'text 502', 'JSON 502', 'JSON 500']) {
    test(`${rpc} committed before ${fault} preserves the photo and recovers once`, async (t) => {
      const dispatched: string[] = []
      const api = createApp(undefined, Date.now, async (id) => {
        dispatched.push(id)
        localSql("update public.scan_tasks set workflow_id='started' where observation_id=:'id'", { id })
      })
      const p = player(undefined, api)
      const body = { ...(await p.put((await sample()).photo)), discovery }
      const send = () => p.request('observations', body)
      const original = globalThis.fetch
      let committedId: string | undefined
      const upstream = t.mock.method(globalThis, 'fetch', async (...args: Parameters<typeof fetch>) => {
        const response = await original(...args)
        if (!response.url.endsWith('/rpc/' + rpc) || !response.ok) return response
        committedId = (await response.json()).id
        if (fault === 'disconnect') throw new TypeError('Connection lost')
        if (fault === 'text 502') return new Response('Bad Gateway', { status: 502 })
        return Response.json(
          {
            code: fault === 'JSON 502' ? '23514' : 'PROXY',
            message: 'Bad Gateway',
            hint: null,
            details: null,
          },
          { status: fault === 'JSON 502' ? 502 : 500 },
        )
      })
      const failed = await send()
      upstream.mock.restore()
      assert.ok(committedId)
      assert.equal(failed.status, 503)
      assert.deepEqual(await failed.json(), {
        code: 'unavailable',
        retryable: true,
        submissionId: body.submissionId,
      })

      const lookup = await p.request('submissions/' + body.submissionId)
      assert.equal(lookup.status, 200)
      const receipt = await lookup.json()
      assert.partialDeepStrictEqual(receipt, {
        id: committedId,
        submissionId: body.submissionId,
        remaining: 4,
        charged: 1,
      })
      assert.deepEqual(dispatched, [])
      assert.deepEqual(await (await send()).json(), receipt)
      assert.deepEqual(await (await send()).json(), receipt)
      assert.deepEqual(dispatched, [committedId])
      assert.equal((await p.scanner()).remaining, 4)
      const photo = await p.request('observations/' + committedId + '/photo?instanceId=' + p.instanceId)
      assert.equal(photo.status, 200)
      assert.equal((await sharp(await photo.arrayBuffer()).metadata()).format, 'jpeg')
      assert.equal(
        localSql(
          `select count(*), sum(micros), count(l.observation_id) from public.player_scans s
           join public.scan_reservations r on r.observation_id=s.id
           join public.scan_tasks t on t.observation_id=s.id
           left join public.discovery_locations l on l.observation_id=s.id
           where s.submission_id=:'submission'`,
          { submission: body.submissionId },
        ),
        located ? '1|60000|1' : '1|60000|0',
      )
    })
  }

  test(`${rpc} rollback removes the private copy and leaves the scan uncharged`, async (t) => {
    const p = player()
    const body = { ...(await p.put((await sample()).photo)), discovery }
    const original = globalThis.fetch
    let key = ''
    let stored = false
    let sqlState = ''
    const upstream = t.mock.method(
      globalThis,
      'fetch',
      async (input: RequestInfo | URL, init?: RequestInit) => {
        if (!String(input).endsWith('/rpc/' + rpc)) return original(input, init)
        const intake = JSON.parse(String(init?.body))
        key = intake.asset_key
        stored = (await storage.fetch(bucket + '/' + key, { method: 'HEAD' })).ok
        const invalid = located ? { lat: 91 } : { size_bytes: 0 }
        const response = await original(input, {
          ...init,
          body: JSON.stringify({ ...intake, ...invalid }),
        })
        sqlState = (await response.clone().json()).code
        return response
      },
    )
    const failed = await p.request('observations', body)
    upstream.mock.restore()
    assert.equal(sqlState, '23514')
    assert.equal(failed.status, 503)
    assert.deepEqual(await failed.json(), {
      code: 'unavailable',
      retryable: true,
      submissionId: body.submissionId,
    })
    assert.ok(stored)
    assert.equal((await storage.fetch(bucket + '/' + key)).status, 404)
    assert.equal((await p.request('submissions/' + body.submissionId)).status, 404)
    assert.partialDeepStrictEqual(await p.scanner(), { remaining: 5, active: null })
    assert.equal((await p.request('observations', body)).status, 200)
  })
}
