import { cleanPrivateAssets } from '../../../apps/api/src/modules/retention/index.js'
import { illustrateScan, identifyScan } from '../../../apps/api/src/modules/scans/index.js'
import { controlledIllustration } from '@darwindex/ai/controlled-illustration'
import { privatePhotos } from '../../../apps/api/src/infrastructure/photos.js'
import { controlledIdentification } from '@darwindex/ai/controlled-identification'
import sharp from 'sharp'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { test } from 'node:test'
import { createApp } from '../../../apps/api/src/app.js'
import { admin, localSql, sample } from '../../fixtures/services.js'
import { player, acceptedScan } from '../../fixtures/player.js'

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
    return id
  }
  const unresolved = await verify('unknown', null)
  const ended = await verify('unconfirmed', { sourceId: 'fixture:other' })
  const photo = (id: string) =>
    localSql("select photo_key from public.player_scans where id=:'id'", { id })
  const pendingPhoto = photo(unresolved)
  const finalPhoto = photo(ended)
  localSql(
    `update public.player_scans set received_at='2020-01-01Z' where id in (:'unresolved',:'ended');
    update public.scan_calls set created_at='2020-01-01Z' where observation_id in (:'unresolved',:'ended');
    update public.scan_tasks set settled_at='2021-01-01Z' where observation_id=:'ended'`,
    { unresolved, ended },
  )
  await cleanPrivateAssets(admin, '2021-01-01T21:59:59.999Z')
  assert.ok(await privatePhotos().find(finalPhoto))
  await cleanPrivateAssets(admin, '2021-01-01T22:00:00Z')
  assert.equal(await privatePhotos().find(finalPhoto), null)
  assert.ok(await privatePhotos().find(pendingPhoto))
  assert.equal(
    localSql(
      "select count(*) from public.scan_calls where observation_id=:'ended' and actual_micros is null",
      { ended },
    ),
    '1',
  )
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
      assert.partialDeepStrictEqual((await (await p.request('growth')).json()).today, {
        scans: mode === 'carryover' ? 0 : 1,
        used: 0,
        returned: 1,
        cards: 0,
      })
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
      assert.equal((await (await next.request('growth')).json()).today.returned, 0)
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
