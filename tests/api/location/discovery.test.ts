import { beforeReply } from '../../helpers/concurrency.js'
import { regionalSelection } from '../../../apps/api/src/region.js'
import { illustrateScan } from '../../../apps/api/src/illustration.js'
import { controlledIllustration } from '../../../packages/ai/controlled-illustration.js'
import { privatePhotos } from '../../../apps/api/src/infrastructure/photos.js'
import { identifyScan } from '../../../apps/api/src/identification.js'
import { controlledIdentification } from '../../../packages/ai/controlled-identification.js'
import assert from 'node:assert/strict'
import { randomUUID, createHash } from 'node:crypto'
import { test } from 'node:test'
import {
  admin,
  localSql,
  sample,
  storage,
  seedStorage,
  bucket,
  catalogBucket,
} from '../../fixtures/services.js'
import { player, readyCard } from '../../fixtures/player.js'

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
