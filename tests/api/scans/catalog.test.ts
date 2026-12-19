import assert from 'node:assert/strict'
import { randomUUID, createHmac } from 'node:crypto'
import { test } from 'node:test'
import sharp from 'sharp'
import { localSql, catalogBucket, seedStorage } from '../../fixtures/services.js'
import { app } from '../../fixtures/player.js'
import { AssetResult } from '../../../packages/contracts/admin.js'

test('catalog selection survives replay, stale review, failed drawing and missing distribution', async (t) => {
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
      .png()
      .toBuffer()
  ).toString('base64')
  const upload = { action: 'upload', version: 0, illustration: png }
  assert.equal((await request(upload, 'assets', 'player=' + token)).status, 401)
  assert.equal((await request({ ...upload, illustration: 'broken' })).status, 400)
  assert.equal((await read(upload)).selected, null)
  const select = {
    action: 'select',
    version: 1,
    original: true,
    recognizable: true,
    matches: true,
    rights: 'Synthetic fixture',
  }
  assert.equal((await request(select)).status, 409)
  await read({ action: 'upload', version: 1, silhouette: png })
  assert.equal((await request({ ...select, version: 2, matches: false })).status, 400)
  const approved = await read({ ...select, version: 2 })
  assert.equal(approved.selected?.rights, select.rights)
  assert.ok(approved.selected?.illustration)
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
  assert.notEqual(result.candidate?.illustration, approved.selected.illustration)
  assert.deepEqual(result.selected, approved.selected)
  assert.equal(calls(), '1|50000')
  const saved = await read({ ...select, version: 4 })
  assert.equal(saved.selected?.illustration, result.candidate?.illustration)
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
  const complete = await read({ action: 'upload', version: 7, illustration: png, silhouette: png })
  assert.ok(complete.candidate?.illustration)
  const current = sql(
    "select selected->>'illustration' from public.catalog_asset_revisions where species_id=:'id' order by version desc limit 1",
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
