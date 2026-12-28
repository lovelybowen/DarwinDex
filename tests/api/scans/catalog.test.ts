import assert from 'node:assert/strict'
import { randomUUID, createHmac } from 'node:crypto'
import { test } from 'node:test'
import sharp from 'sharp'
import { localSql, catalogBucket, seedStorage } from '../../fixtures/services.js'
import { app } from '../../fixtures/player.js'
import { catalogFixture } from '@darwindex/ai/controlled-catalog'
import { AssetResult, Batch, BatchHistory, GenerationResult } from '../../../packages/contracts/admin.js'

function fixture(t: import('node:test').TestContext) {
  const email = randomUUID() + '@example.test'
  const token = randomUUID()
  const hash = createHmac('sha256', process.env.SUPABASE_SERVICE_ROLE_KEY!)
    .update('admin-login:' + token)
    .digest('hex')
  const id = randomUUID()
  const sql = (query: string) => localSql(query, { email, hash, id })
  const prior = sql('select daily_limit_micros from public.catalog_policy')
  sql(`insert into auth.users(id,email,email_confirmed_at) values(gen_random_uuid(),:'email',now());
insert into public.admin_grants(email) values(:'email');
insert into public.admin_sessions(token_hash,grant_id,identity_id)
select :'hash',g.id,u.id from public.admin_grants g join auth.users u using(email) where email=:'email';
insert into public.published_scan_species(species_id,release_id,source_ids,scientific_name,zh,en,collecting,rarity)
values(:'id',gen_random_uuid(),array[:'id'],'Fixture cat','家猫','Cat',false,'rare');
update public.catalog_policy set daily_limit_micros=0`)
  t.after(() =>
    localSql(
      `delete from public.catalog_calls where task in (select id from public.catalog_drawings where species_id=:'id');
delete from public.catalog_calls where task in (select id from public.catalog_generations where species_id=:'id');
delete from public.catalog_generations where species_id=:'id';
delete from public.catalog_revisions where species_id=:'id';
delete from public.catalog_drafts where species_id=:'id';
delete from public.catalog_drawings where species_id=:'id';
delete from public.catalog_asset_revisions where species_id=:'id';
delete from public.published_scan_species where species_id=:'id';
delete from public.admin_grants where email=:'email';
update public.catalog_policy set daily_limit_micros=:'prior'`,
      { id, email, prior },
    ),
  )
  const request = (body?: object, path = 'assets', cookie = 'admin=' + token) =>
    app.request('/v1/admin/drafts/' + id + '/' + path, {
      method: body ? 'POST' : 'GET',
      headers: { origin: process.env.ADMIN_ORIGIN!, cookie, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })
  return { request, sql, token }
}

test('catalog selection survives replay, stale review, failed drawing and missing distribution', async (t) => {
  const { request, sql, token } = fixture(t)
  async function read(body?: object, path?: string) {
    const response = await request(body, path)
    assert.equal(response.status, 200)
    return AssetResult.parse(await response.json())
  }
  const calls = () =>
    sql(
      "select count(*),coalesce(sum(actual_micros),0) from public.catalog_calls c join public.catalog_drawings d on d.id=c.task where species_id=:'id'",
    )
  const png = (
    await sharp({ create: { width: 32, height: 32, channels: 3, background: '#182236' } })
      .extend({ top: 8, bottom: 8, left: 8, right: 8, background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .png()
      .toBuffer()
  ).toString('base64')
  const upload = { action: 'upload', version: 0, silhouette: png }
  assert.equal((await request(upload, 'assets', 'player=' + token)).status, 401)
  assert.equal((await request({ ...upload, silhouette: 'broken' })).status, 400)
  const opaque = (
    await sharp({ create: { width: 32, height: 32, channels: 3, background: 'black' } })
      .png()
      .toBuffer()
  ).toString('base64')
  assert.equal((await request({ ...upload, silhouette: opaque })).status, 400)
  const uploaded = await read(upload)
  assert.equal(uploaded.selected, null)
  assert.ok(uploaded.candidate?.silhouette)
  assert.ok(!('illustration' in uploaded.candidate))
  const pixels = await sharp(Buffer.from(uploaded.candidate.silhouette, 'base64')).raw().toBuffer()
  assert.equal(pixels[3], 0)
  assert.equal(pixels.readUInt32BE((128 * 256 + 128) * 4), 0x111827ff)
  const select = {
    action: 'select',
    version: 1,
    rights: 'Synthetic fixture',
  }
  assert.equal((await request({ ...select, version: 0 })).status, 409)
  await read({ action: 'upload', version: 1, silhouette: png })
  assert.equal((await request({ ...select, version: 2, rights: '  ' })).status, 400)
  const approved = await read({ ...select, version: 2 })
  assert.equal(approved.selected?.rights, select.rights)
  assert.ok(approved.selected?.silhouette)
  assert.equal(approved.candidate, null)
  const draw = { version: 3, requestId: randomUUID() }
  const blocked = { ...draw, requestId: randomUUID() }
  assert.equal((await request(blocked, 'draw')).status, 409)
  assert.equal(calls(), '0|0')
  sql('update public.catalog_policy set daily_limit_micros=10000000')
  assert.equal((await request(blocked, 'draw')).status, 409)
  await Promise.all([read(draw, 'draw'), read(draw, 'draw')])
  const result = await read()
  assert.equal(result.history[0]?.status, 'ready')
  assert.notEqual(result.candidate?.silhouette, approved.selected.silhouette)
  assert.deepEqual(result.selected, approved.selected)
  assert.equal(calls(), '1|50000')
  const saved = await read({ ...select, version: 4 })
  assert.equal(saved.selected?.silhouette, result.candidate?.silhouette)
  assert.deepEqual(await read(draw, 'draw'), saved)
  assert.equal((await request({ ...select, version: 4 })).status, 409)
  const failure = { version: 5, requestId: randomUUID() }
  const key = process.env.CATALOG_R2_WRITE_SECRET!
  try {
    delete process.env.CATALOG_R2_WRITE_SECRET
    assert.equal((await request(failure, 'draw')).status, 503)
  } finally {
    process.env.CATALOG_R2_WRITE_SECRET = key
  }
  assert.equal((await request(failure, 'draw')).status, 409)
  const failed = await read()
  assert.equal(failed.history[0]?.status, 'failed')
  assert.deepEqual(failed.selected, saved.selected)
  const record = {
    url: 'https://example.test/range',
    date: '2026-12-19',
    version: '1',
    license: 'CC0',
    attribution: 'Fixture',
    processing: 'Synthetic polygons',
  }
  const source = { en: 'Sample', zh: '示例' }
  const feature = {
    type: 'Feature',
    properties: { source, precision: { en: 'Predicted', zh: '预测' } },
    geometry: {
      type: 'MultiPolygon',
      coordinates: [
        [
          [
            [0, 0],
            [0, 1],
            [1, 1],
            [0, 0],
          ],
        ],
      ],
    },
  }
  const range = { action: 'range', version: 5, record, geojson: JSON.stringify(feature), verified: true }
  assert.equal((await request({ ...range, record: { ...record, license: ' ' } })).status, 400)
  assert.equal(
    (await request({ ...range, geojson: range.geojson.replace('[0,1]', '[0,0]') })).status,
    400,
  )
  const mapped = await read(range)
  assert.deepEqual(JSON.parse(mapped.distribution!.geojson!), feature)
  assert.deepEqual(mapped.distribution?.record, record)
  await seedStorage.fetch(catalogBucket + '/ranges/' + mapped.distribution!.digest + '.geojson', {
    method: 'DELETE',
  })
  assert.equal((await read()).distribution?.geojson, null)
  assert.equal((await read({ action: 'hide', version: 6 })).distribution, null)
  assert.deepEqual((await read()).selected, saved.selected)
  const complete = await read({ action: 'upload', version: 7, silhouette: png })
  assert.ok(complete.candidate?.silhouette)
  const current = sql(
    "select selected->>'silhouette' from public.catalog_asset_revisions where species_id=:'id' order by version desc limit 1",
  )
  const url = catalogBucket + '/artwork/' + current + '.png'
  const original = await (await seedStorage.fetch(url)).arrayBuffer()
  try {
    assert.ok((await seedStorage.fetch(url, { method: 'DELETE' })).ok)
    assert.equal((await request({ ...select, version: 8 })).status, 409)
  } finally {
    assert.ok((await seedStorage.fetch(url, { method: 'PUT', body: new Uint8Array(original) })).ok)
  }
  assert.deepEqual((await read()).selected, saved.selected)
  assert.equal(calls(), '2|100000')
  assert.equal(
    sql("select card_profile is not null from public.published_scan_species where species_id=:'id'"),
    'f',
  )
})

test('source-backed bilingual suggestions isolate revisions, retries and unsettled production costs', async (t) => {
  const { request, sql } = fixture(t)
  const original = catalogFixture.generate
  const call = t.mock.method(catalogFixture, 'generate')
  const command = (version: number, module = 'all') => ({ version, module, requestId: randomUUID() })
  async function generate(body?: object, status = 200) {
    const response = await request(body, 'generate')
    const result = await response.json()
    assert.equal(response.status, status, JSON.stringify(result).slice(0, 160))
    return GenerationResult.parse(result)
  }
  const blocked = command(0)
  assert.equal((await request(blocked, 'generate', '')).status, 401)
  assert.equal((await generate(blocked, 409)).status, 'source')
  sql(`update public.published_scan_species set source_ids=array['gbif:990085'] where species_id=:'id';
  insert into public.catalog_drafts(species_id,scientific_name,synonyms,source) values(:'id','Fixture cat','{}',
    '{"provider":"gbif","externalId":"990085","version":"1","date":"2026-12-19","license":"CC0","attribution":"Fixture","processing":"Verified","url":"https://www.gbif.org/species/990085"}');
  insert into public.catalog_asset_revisions(species_id,version,editor,action,selected)
    select :'id',1,grant_id,'select','{"rights":"Manual"}' from public.admin_sessions where token_hash=:'hash'`)
  const live = () =>
    sql("select to_jsonb(s) from public.published_scan_species s where species_id=:'id'")
  const before = live()
  const denied = await generate(blocked, 409)
  assert.equal(denied.status, 'budget')
  assert.equal(denied.draft.version, 0)
  sql('update public.catalog_policy set daily_limit_micros=10000000')
  assert.deepEqual(await generate(blocked, 409), denied)
  assert.equal(call.mock.callCount(), 0)
  const start = command(0)
  call.mock.mockImplementationOnce(async (input, part) => {
    const result = await original(input, part)
    result.output.clues = Array(3).fill({ en: 'A CAT', zh: '家猫' })
    return result
  })
  const [one, two] = await Promise.all([generate(start), generate(start)])
  assert.equal(one.receipt?.id, two.receipt?.id)
  assert.equal(call.mock.callCount(), 1)
  const first = await generate()
  assert.deepEqual(first.job?.failed, ['clues'])
  assert.equal(first.job?.suggestions.clues, undefined)
  assert.equal(first.job?.suggestions.facts?.length, 5)
  assert.deepEqual(first.draft.content, denied.draft.content)
  await generate({ ...start, module: 'scores' }, 409)
  await generate(command(0), 409)
  const retry = await generate(command(1, 'clues'))
  assert.deepEqual(retry.job?.failed, [])
  assert.equal(retry.job?.attempt, 2)
  assert.equal(retry.job?.charge, 1000)
  assert.deepEqual(retry.job?.suggestions.guide, first.job?.suggestions.guide)
  assert.equal(retry.job?.suggestions.clues?.length, 3)
  assert.doesNotMatch(JSON.stringify(retry.job?.suggestions.clues), /cat|猫/i)
  assert.deepEqual(retry.job?.preset, {
    rules: 'v1',
    prompt: 'v3',
    skill: 'v2',
    model: 'local-fixture-v1',
  })
  assert.equal(retry.job?.source.externalId, '990085')
  assert.equal(retry.job?.suggestions.scores?.ovr, 64)
  assert.equal(retry.job?.suggestions.scores?.weighted, 1.45)
  assert.equal(retry.draft.version, 2)
  assert.deepEqual(retry.draft.content, denied.draft.content)
  const replay = await generate(start)
  assert.deepEqual(replay.receipt, { id: first.job?.id, version: 1, charge: 1000 })
  assert.equal(replay.job?.id, retry.job?.id)
  assert.equal(call.mock.callCount(), 2)
  const unknown = command(2)
  call.mock.mockImplementationOnce(async () => {
    throw new Error('Result not confirmed')
  })
  assert.equal((await request(unknown, 'generate')).status, 503)
  const pending = await generate(unknown)
  assert.equal(pending.job?.status, 'pending')
  assert.equal(pending.job?.charge, null)
  await generate(command(3), 409)
  assert.equal(call.mock.callCount(), 3)
  const costs = () =>
    sql(`select count(*),sum(actual_micros),count(*) filter(where c.status='unknown'),
    count(*) filter(where c.work='artwork') from public.catalog_calls c join public.catalog_generations g on c.task=g.id where species_id=:'id'`)
  assert.equal(costs(), '3|2000|1|0')
  sql(
    `select public.finish_catalog_generation(id,'{}',700) from public.catalog_generations where species_id=:'id' and version=3`,
  )
  assert.equal(costs(), '3|2700|0|0')
  assert.equal((await generate(unknown)).job?.charge, 700)
  assert.equal(call.mock.callCount(), 3)
  const complete = await generate(command(3))
  assert.deepEqual(complete.job?.failed, [])
  const proposed = complete.job!.suggestions
  assert.ok(
    proposed.guide?.introduction.zh &&
      proposed.guide.introduction.en &&
      proposed.guide.trait.zh &&
      proposed.guide.trait.en,
  )
  assert.equal(proposed.scores?.stats.length, 6)
  assert.equal(proposed.scores?.rarity, 'common')
  call.mock.mockImplementationOnce(async (input, part) => {
    const result = await original(input, part)
    result.output.facts = []
    return result
  })
  const failed = await generate(command(4, 'facts'))
  assert.deepEqual(failed.job?.failed, ['facts'])
  assert.deepEqual(failed.job?.suggestions, proposed)
  assert.equal(live(), before)
  assert.equal(
    sql("select selected->>'rights' from public.catalog_asset_revisions where species_id=:'id'"),
    'Manual',
  )
})

test('mixed draft batches recover original receipts and retry only the failed module', async (t) => {
  const { sql, token } = fixture(t)
  const requestId = randomUUID()
  const names = [
    'Erinaceus europaeus',
    'Fixture cat',
    'Vulpes vulpes',
    'Lynx lynx',
    'Buteo buteo',
    'Lutra lutra',
    'Buteo  buteo',
  ]
  const url = '/v1/admin/batches'
  const headers = {
    origin: process.env.ADMIN_ORIGIN!,
    cookie: 'admin=' + token,
    'content-type': 'application/json',
  }
  function request(path: string, body?: object, method = body ? 'POST' : 'GET') {
    return app.request(path, { method, headers, body: JSON.stringify(body) })
  }
  const detail = async () => Batch.parse(await (await request(url + '/' + requestId)).json())
  const retry = (body: object) =>
    request(url + '/' + requestId + '/retry', { requestId: randomUUID(), ...body })
  const submit = () => request(url, { requestId, names })
  assert.equal((await app.request(url, { headers: { origin: headers.origin } })).status, 401)
  sql('update public.catalog_policy set daily_limit_micros=10000000')
  t.after(() =>
    sql(`create temporary table touched as select distinct species->>'speciesId' species_id from public.catalog_batch_rows where batch='${requestId}' and state='generated';
  delete from public.catalog_calls where task in (select id from public.catalog_generations join touched using(species_id));
  delete from public.catalog_generations where species_id in (select species_id from touched);
  delete from public.catalog_revisions where species_id in (select species_id from touched);
  delete from public.catalog_drafts where species_id in (select species_id from touched);
  delete from public.catalog_batches where id='${requestId}';`),
  )
  const original = catalogFixture.generate
  const calls = t.mock.method(
    catalogFixture,
    'generate',
    async (input: Parameters<typeof original>[0], part: string) => {
      if (input.scientificName === 'Lutra lutra') throw new Error('unknown')
      const result = await original(input, part)
      if (input.scientificName === 'Buteo buteo' && part === 'all') result.output.clues = []
      return { ...result, charge: 700 }
    },
  )
  const accepted = Batch.parse(await (await submit()).json())
  assert.equal(accepted.running, 7)
  assert.equal((await request(url, { requestId, names: ['Wrong request'] })).status, 409)
  let batch = await detail()
  for (let i = 0; i < 100 && batch.running > 1; i++) {
    await new Promise((resolve) => setTimeout(resolve, 30))
    batch = await detail()
  }
  const history = BatchHistory.parse(await (await request(url)).json())
  assert.equal(history.batches[0]?.id, requestId)
  assert.deepEqual(
    batch.rows.map((r) => r.state),
    ['ready', 'duplicate', 'missing', 'conflict', 'partial', 'pending', 'duplicate'],
  )
  assert.equal(batch.rows[1]?.species?.speciesId, sql("select :'id'"))
  const partial = batch.rows[4]!
  assert.equal(batch.rows[6]?.species?.speciesId, partial.species?.speciesId)
  assert.deepEqual(partial.failed, ['clues'])
  const pending = batch.rows[5]!.calls[0]!
  assert.equal(pending.charge, null)
  assert.equal(pending.reserved, 1000)
  assert.equal((await retry({ line: 6, module: 'all', receipt: pending.id })).status, 409)
  assert.deepEqual(Batch.parse(await (await submit()).json()), batch)
  assert.equal(calls.mock.callCount(), 3)

  const draft = '/v1/admin/drafts/' + partial.species!.speciesId
  const suggestions = async () =>
    GenerationResult.parse(await (await request(draft + '/generate')).json())
  const before = await suggestions()
  const content = { ...before.draft.content, trait: { en: 'Manual', zh: '人工' } }
  assert.equal((await request(draft, { version: 1, content }, 'PATCH')).status, 200)
  const action = { requestId: randomUUID(), line: 5, module: 'clues', receipt: partial.calls[0]!.id }
  assert.equal((await retry({ ...action, module: 'facts' })).status, 409)
  assert.equal((await retry({ ...action, module: 'all' })).status, 409)
  const results = await Promise.all([retry(action), retry(action)])
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 200])
  assert.equal((await retry({ ...action, module: 'facts' })).status, 409)
  const operation = async (id: string) =>
    Batch.parse(
      await (
        await app.request('/v1/admin/operations/' + id, {
          headers: { ...headers, accept: 'application/vnd.darwindex.batch+json' },
        })
      ).json(),
    )
  assert.equal((await operation(requestId)).id, requestId)
  assert.equal((await operation(action.requestId)).rows[4]?.calls.length, 2)
  const after = await suggestions()
  assert.deepEqual(after.draft.content, content)
  assert.deepEqual(after.job?.suggestions.facts, before.job?.suggestions.facts)
  assert.equal(after.job?.suggestions.clues?.length, 3)
  assert.equal(calls.mock.callCount(), 4)
  const restored = (await detail()).rows[4]!
  assert.equal(restored.state, 'ready')
  assert.deepEqual(
    restored.calls.map((c) => [c.module, c.reserved, c.charge]),
    [
      ['all', 1000, 700],
      ['clues', 1000, 700],
    ],
  )
  assert.equal(
    (await request(draft + '/generate', { version: 3, module: 'all', requestId: randomUUID() })).status,
    200,
  )
  const later = (await detail()).rows[4]!
  assert.deepEqual(later.calls, restored.calls)
  assert.equal(later.superseded, true)
  assert.equal(later.state, 'ready')
  sql(`select public.finish_catalog_generation('${pending.id}','{}',500)`)
  assert.equal((await detail()).rows[5]!.calls[0]?.charge, 500)
  const source = {
    ...partial.species!.source!,
    externalId: '990876',
    url: 'https://www.gbif.org/species/990876',
  }
  const repair = { line: 3, draft: { scientificName: 'Vulpes vulpes', synonyms: [], source } }
  sql('update public.catalog_policy set daily_limit_micros=0')
  const denied = Batch.parse(await (await retry(repair)).json()).rows[2]!
  assert.equal(denied.state, 'budget')
  assert.equal(denied.calls[0]?.reserved, 0)
  sql('update public.catalog_policy set daily_limit_micros=10000000')
  assert.equal((await retry({ line: 3, receipt: denied.calls[0]?.id, module: 'all' })).status, 200)
  assert.equal((await detail()).rows[2]!.state, 'ready')
  assert.equal((await detail()).rows[3]!.state, 'conflict')
  assert.equal(
    sql(`select count(*) from public.catalog_batch_rows r where batch='${requestId}' and state='generated'
    and (exists(select from public.catalog_drawings where species_id=r.species->>'speciesId')
      or exists(select from public.published_scan_species where species_id=r.species->>'speciesId'))`),
    '0',
  )
})
