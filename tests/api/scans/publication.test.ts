import { activity } from '../../helpers/activity.js'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID, createHmac } from 'node:crypto'
import sharp from 'sharp'
import { controlledIdentification } from '@darwindex/ai/controlled-identification'
import { controlledIllustration } from '@darwindex/ai/controlled-illustration'
import { identifyScan, illustrateScan } from '../../../apps/api/src/modules/scans/index.js'
import { privatePhotos } from '../../../apps/api/src/infrastructure/photos.js'
import { cleanPrivateAssets } from '../../../apps/api/src/modules/retention/index.js'
import { admin, localSql } from '../../fixtures/services.js'
import { app, acceptedScan, deletionReview } from '../../fixtures/player.js'

test('reviewed publications switch scans and Dex atomically and preserve old card acquisition', async (t) => {
  function administrator() {
    const email = randomUUID() + '@example.test'
    const token = randomUUID()
    const hash = createHmac('sha256', process.env.SUPABASE_SERVICE_ROLE_KEY!)
      .update('admin-login:' + token)
      .digest('hex')
    const actor = localSql(
      `insert into auth.users(id,email,email_confirmed_at) values(gen_random_uuid(),:'email',now());
 insert into public.admin_grants(email) values (:'email');
 insert into public.admin_sessions(token_hash,grant_id,identity_id)
 select :'hash',g.id,u.id from public.admin_grants g join auth.users u using(email) where email=:'email' returning grant_id`,
      { hash, email },
    )
    return { email, token, actor }
  }
  const { email, token, actor } = administrator(),
    peer = administrator()
  const a = randomUUID(),
    b = randomUUID()
  const sql = (q: string) => localSql(q, { a, b, email })
  const prior = sql(
    "select release_id from public.published_scan_species where source_ids=array['fixture:cat']",
  )

  t.after(() =>
    localSql(
      `drop trigger if exists stop_release on public.published_scan_species;
 drop function if exists public.stop_release();
 delete from public.scan_pauses where species_id in (:'a',:'b');
 delete from public.catalog_availability_events where species_id in (:'a',:'b');
 delete from public.catalog_releases where publisher in (:'actor',:'peer');
 delete from public.published_scan_species where species_id in (:'a',:'b');
 update public.published_scan_species set release_id=:'prior' where source_ids=array['fixture:cat'];
 delete from public.catalog_reviews where species_id in (:'a',:'b');
 delete from public.catalog_asset_revisions where species_id in (:'a',:'b');
 delete from public.catalog_revisions where species_id in (:'a',:'b');
 delete from public.catalog_drafts where species_id in (:'a',:'b');
 delete from public.admin_grants where email in (:'email',:'other')`,
      { a, b, email, prior, actor, peer: peer.actor, other: peer.email },
    ),
  )
  const request = async (path: string, body?: object, status = 200, cookie = 'admin=' + token) => {
    const res = await app.request('/v1/admin/' + path, {
      method: body ? (path.endsWith(a) || path.endsWith(b) ? 'PATCH' : 'POST') : 'GET',
      headers: { origin: process.env.ADMIN_ORIGIN!, cookie, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })
    const result = await res.json()
    assert.equal(res.status, status, path + ' ' + JSON.stringify(result).slice(0, 130))
    return result
  }
  const png = (
    await sharp({ create: { width: 64, height: 64, channels: 3, background: 'black' } })
      .extend({ top: 8, bottom: 8, left: 8, right: 8, background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .png()
      .toBuffer()
  ).toString('base64')
  const name = { en: 'Field mouse', zh: '田鼠' }
  const fact = { en: 'It can climb.', zh: '善于攀爬。' }
  const content = {
    categoryId: 'mammals',
    name,
    rarity: 'rare',
    stats: [20, 30, 40, 50, 60, 70],
    introduction: fact,
    trait: fact,
    facts: Array(5).fill(fact),
    clues: [name, fact, fact],
  }
  const approve = (id: string, version: number, revision: number) =>
    request('drafts/' + id + '/review', {
      version,
      revision,
      assets: 2,
      requestId: randomUUID(),
      outcome: 'approve',
      checks: {
        identity: true,
        translations: true,
        scores: true,
        artwork: true,
        similar: true,
        rights: true,
        glyphs: true,
        previews: true,
      },
      samples: {
        appearance: 'a'.repeat(64),
        pose: 'b'.repeat(64),
        lighting: 'c'.repeat(64),
        similar: 'd'.repeat(64),
      },
      reference: 'Isolated fixture',
    })
  for (const [id, scientific, external] of [
    [a, 'Mus testus', '900090'],
    [b, 'Mus alter', '900091'],
  ] as const) {
    localSql(
      `insert into public.catalog_drafts(species_id,scientific_name,synonyms,source) values(:'id',:'scientific','{}',:'source'::jsonb)`,
      {
        id,
        scientific,
        source: JSON.stringify({
          provider: 'gbif',
          externalId: external,
          url: 'https://www.gbif.org/species/' + external,
          version: '1',
          license: 'CC0',
          attribution: 'Fixture',
          processing: 'Verified',
          date: '2026-12-19',
        }),
      },
    )
    const path = 'drafts/' + id
    await request(path, { version: 0, content })
    await request(path + '/assets', { version: 0, action: 'upload', silhouette: png })
    await request(path + '/assets', {
      version: 1,
      action: 'select',
      rights: 'Local fixture',
    })
    assert.equal((await approve(id, 1, 0)).current, true)
  }
  const first = { id: a, revision: 1 },
    second = { id: b, revision: 1 }
  const preview = (base: number, ...selection: (typeof first)[]) =>
    request('release-previews', { base, selection })
  const publish = (
    { id, base, selection }: { id: string; base: number; selection: (typeof first)[] },
    status = 200,
    cookie?: string,
  ) => request('releases', { id, base, selection, confirmed: true }, status, cookie)
  const count = () =>
    sql("select count(*) from public.published_scan_species where species_id in (:'a',:'b')")
  await request('releases', undefined, 401, 'player=' + token)
  await request('release-previews', { base: 0, selection: [first, first] }, 400)
  assert.equal((await request('releases')).drafts.length, 2)
  const single = await preview(0, first)
  assert.equal(single.status, 'preview')
  assert.equal(count(), '0')
  const other = 'admin=' + peer.token
  await publish(single, 404, other)
  await request('operations/' + single.id, undefined, 404, other)
  const invalid = await preview(0, first, { ...second, revision: 2 })
  assert.equal(invalid.status, 'blocked')
  assert.equal(invalid.blockers[0].id, b)
  const missing = await preview(0, first, second)
  const bucket = process.env.CATALOG_R2_BUCKET_URL!
  try {
    process.env.CATALOG_R2_BUCKET_URL = bucket + '-missing'
    assert.equal((await publish(missing)).blockers[0].reason, 'artwork')
  } finally {
    process.env.CATALOG_R2_BUCKET_URL = bucket
  }
  assert.equal(count(), '0')
  await publish({ ...single, selection: [second] }, 409)
  const concurrent = await preview(0, second)
  const receipt = await publish(single)
  assert.equal(receipt.status, 'published')
  const reread = await request('catalog/identity', { query: 'Mus testus' })
  assert.equal(reread.records[0].state, 'published')
  assert.deepEqual(
    reread.records[0].source,
    single.manifest.find((row: { id: string }) => row.id === a).after.card_profile.source,
  )
  assert.equal(reread.records[0].source.license, 'CC0')
  assert.equal((await publish(concurrent)).status, 'blocked')
  const lookup = 'operations/' + single.id
  assert.deepEqual(await request(lookup), receipt)
  assert.deepEqual(await publish(single), receipt)
  assert.equal(count(), '1')
  const scan = async (species = a) => {
    const job = await acceptedScan()
    await identifyScan(job.id, async (input) => ({
      ...(await controlledIdentification(input)),
      scientificName: species === a ? 'Mus testus' : 'Mus alter',
      sourceId: species === a ? 'gbif:900090' : 'gbif:900091',
    }))
    return job
  }
  const { p, id, check } = await scan()
  assert.deepEqual((await (await check()).json()).identification.commonName, name)
  const browse = async () => (await (await p.request('dex?rarity=rare')).json()).entries[0]
  const hidden = await browse()
  assert.ok(hidden.silhouettePng)
  assert.equal(hidden.clue, null)
  assert.doesNotMatch(JSON.stringify(hidden), /Mus testus|田鼠|Field mouse|900090|digest/)
  await illustrateScan(id, controlledIllustration(privatePhotos().read))
  const card = await (await p.request('observations/' + id + '/card?instanceId=' + p.instanceId)).json()
  const path = 'cards/' + card.id
  assert.equal(
    (await p.request(path + '/save', { requestId: randomUUID(), instanceId: p.instanceId })).status,
    200,
  )
  const image = async () => Buffer.from(await (await p.request(path + '/illustration')).arrayBuffer())
  const original = await image()
  assert.ok(original.length > 100)
  const stale = await preview(1, second)
  const update = {
    ...content,
    rarity: 'epic',
    name: { en: 'Mouse', zh: '小鼠' },
    stats: [90, 90, 90, 90, 90, 90],
    introduction: { en: 'Updated', zh: '更新' },
  }
  await request('drafts/' + b, { version: 1, content: update })
  assert.equal((await publish(stale)).status, 'blocked')
  await approve(b, 2, 1)
  await request('drafts/' + a, { version: 1, content: update })
  await approve(a, 2, 1)
  const multi = () => preview(1, { id: a, revision: 2 }, { id: b, revision: 2 })
  const failed = await multi()
  assert.equal(failed.status, 'preview')
  sql(`create function public.stop_release() returns trigger language plpgsql as $$
 begin raise exception 'simulated projection failure';end $$;
 create trigger stop_release before update of release_id on public.published_scan_species
 for each row when(old.source_ids=array['fixture:cat']) execute function public.stop_release()`)
  assert.equal((await publish(failed)).status, 'failed')
  sql('drop trigger stop_release on public.published_scan_species; drop function public.stop_release()')
  assert.equal((await publish(failed)).status, 'failed')
  assert.equal(count(), '1')
  assert.equal((await browse()).key, hidden.key)
  const batch = await multi()
  const competing = await request(
    'release-previews',
    { base: batch.base, selection: batch.selection },
    200,
    other,
  )
  const [one, two, rival] = await Promise.all([
    publish(batch),
    publish(batch),
    publish(competing, 200, other),
  ])
  assert.deepEqual(one, two)
  assert.deepEqual([one.status, rival.status].sort(), ['blocked', 'published'])
  assert.equal(count(), '2')
  assert.equal((await request('releases')).history.length, 2)
  assert.deepEqual((await request('releases/' + single.id)).manifest, single.manifest)
  const detail = await (await p.request('dex/' + hidden.key + '/cards')).json()
  assert.equal(detail.rarity, 'rare')
  assert.deepEqual(detail.stats, update.stats)
  assert.deepEqual(detail.introduction, update.introduction)
  assert.deepEqual(detail.identification.commonName, update.name)
  assert.deepEqual(await image(), original)
  const next = await scan()
  assert.deepEqual((await (await next.check()).json()).identification.commonName, update.name)
  await illustrateScan(next.id, controlledIllustration(privatePhotos().read))
  assert.equal(
    (
      await (
        await next.p.request('observations/' + next.id + '/card?instanceId=' + next.p.instanceId)
      ).json()
    ).rarity,
    'epic',
  )
  const deletedFirst = await scan()
  const pausedFirst = await scan()
  const remove = async (job: typeof deletedFirst) => {
    const decision = await deletionReview(job.p)
    assert.equal((await job.p.request('account/deletions', decision)).status, 204)
  }
  await remove(deletedFirst)
  const delayed = await scan()
  const withdrawn = await scan(b)
  const beforeCard = await scan()
  const auto = await scan()
  await illustrateScan(auto.id, controlledIllustration(privatePhotos().read))
  const pending = await scan(b)
  await illustrateScan(pending.id, controlledIllustration(privatePhotos().read))
  const cardFor = async (job: typeof pending) =>
    (
      await (
        await job.p.request('observations/' + job.id + '/card?instanceId=' + job.p.instanceId)
      ).json()
    ).id
  const pendingId = await cardFor(pending)
  const live = await (await p.request('dex')).json()
  const change = (base: number, revision = 0) => ({
    base,
    revision,
    requestId: randomUUID(),
    confirmed: true,
  })
  const pause = 'species/' + a + '/pause',
    resume = 'species/' + a + '/resume'
  const pauseRequest = change(2)
  await request(pause, pauseRequest, 401, 'player=' + token)
  await request(pause, { ...pauseRequest, confirmed: false }, 400)
  const plan = () => request('rollback-previews', { base: 2, target: 1 })
  const cancelled = await plan()
  const row = (id: string) => cancelled.manifest.find((entry: { id: string }) => entry.id === id)
  assert.equal(row(b).before.collecting, true)
  assert.equal(row(b).after.collecting, false)
  assert.deepEqual(row(a).after.card_profile.stats, content.stats)
  assert.equal((await request('releases')).history.length, 2)
  assert.deepEqual((await (await p.request('dex/' + hidden.key + '/cards')).json()).stats, update.stats)
  const rollback = await plan()
  const [paused, repeated] = await Promise.all([
    request(pause, pauseRequest),
    request(pause, pauseRequest),
  ])
  assert.deepEqual(paused, repeated)
  await request(resume, pauseRequest, 409)
  await request(pause, change(2), 409)
  const save = async (job: typeof pending, cardId: string) =>
    job.p.request('cards/' + cardId + '/save', { requestId: randomUUID(), instanceId: job.p.instanceId })
  assert.equal((await save(next, await cardFor(next))).status, 200)
  const automaticId = await cardFor(auto)
  localSql(
    "update public.player_cards set created_at=now()-interval '30 minutes',expires_at=now() where id=:'id'",
    { id: automaticId },
  )
  assert.equal(
    (await (await auto.p.request('dex?section=paused')).json()).entries[0].coverId,
    automaticId,
  )
  const draw = () => illustrateScan(beforeCard.id, controlledIllustration(privatePhotos().read))
  await Promise.all([draw(), draw()])
  assert.equal((await (await beforeCard.check()).json()).stage, 'paused')
  assert.partialDeepStrictEqual(await beforeCard.p.scanner(), { remaining: 5, used: 0, active: null })
  const deliver = async (job: typeof deletedFirst) =>
    illustrateScan(job.id, controlledIllustration(privatePhotos().read))
  await deliver(pausedFirst)
  await remove(pausedFirst)
  for (const job of [deletedFirst, pausedFirst]) {
    await deliver(job)
    assert.equal((await job.check()).status, 401)
    assert.equal(
      localSql(
        `select stage,coalesce(settlement,'none'),not exists(select from public.player_cards where observation_id=:'id')
      from public.scan_tasks where observation_id=:'id'`,
        { id: job.id },
      ),
      job === deletedFirst ? 'deleted|none|t' : 'paused|returned|t',
    )
  }
  const afterPause = await (await p.request('dex')).json()
  assert.equal(afterPause.openSpecies, live.openSpecies - 1)
  assert.equal(afterPause.collectedSpecies, 0)
  assert.equal(afterPause.pausedSpecies, 1)
  const confirm = { base: 2, target: 1, id: rollback.id, confirmed: true }
  await request('rollbacks', { ...confirm, confirmed: false }, 400)
  await request('rollbacks', { ...confirm, target: 2 }, 409)
  await request('rollbacks', confirm, 404, other)
  await publish({ ...rollback, selection: [first] }, 409)
  const [restored, duplicate] = await Promise.all([
    request('rollbacks', confirm),
    request('rollbacks', confirm),
  ])
  assert.deepEqual(restored, duplicate)
  assert.equal(restored.status, 'published')
  assert.deepEqual(await request('operations/' + rollback.id), restored)
  assert.equal((await request('rollbacks', { ...confirm, id: cancelled.id })).status, 'blocked')
  const history = await request('releases')
  assert.equal(history.history.length, 3)
  assert.partialDeepStrictEqual(history.history[0], {
    version: 3,
    target: 1,
    id: rollback.id,
    publisher: actor,
    count: 2,
  })
  assert.equal(history.availability.find((r: { id: string }) => r.id === a).paused, true)
  assert.equal((await (await p.request('dex?section=paused')).json()).entries[0].key, hidden.key)
  assert.deepEqual((await (await p.request('dex/' + hidden.key + '/cards')).json()).stats, content.stats)
  assert.deepEqual(await image(), original)
  assert.equal((await save(pending, pendingId)).status, 200)
  const old = await (await pending.p.request('dex?section=paused')).json()
  const oldPath = 'dex/' + old.entries[0].key + '/cards'
  assert.deepEqual((await (await pending.p.request(oldPath)).json()).introduction, update.introduction)
  await request('species/' + b + '/resume', change(3), 404)
  await request(resume, change(2, 1), 409)
  await request(resume, change(3, 1))
  await request(pause, change(3, 0), 409)
  await request(pause, pauseRequest)
  assert.equal((await browse()).key, hidden.key)
  assert.equal((await (await beforeCard.check()).json()).stage, 'paused')
  const restore = await request('rollback-previews', { base: 3, target: 2 })
  assert.equal(restore.manifest.find((r: { id: string }) => r.id === b).after.collecting, true)
  assert.equal(
    (await request('rollbacks', { id: restore.id, base: 3, target: 2, confirmed: true })).active,
    4,
  )
  assert.equal((await (await pending.p.request(oldPath)).json()).rarity, 'epic')
  for (const job of [delayed, withdrawn]) {
    await deliver(job)
    await deliver(job)
    assert.equal((await (await job.check()).json()).stage, 'paused')
    assert.partialDeepStrictEqual(await job.p.scanner(), { remaining: 5, used: 0, active: null })
  }
  const drawing = await scan()
  await illustrateScan(drawing.id, async (input) => {
    const image = await controlledIllustration(privatePhotos().read)(input)
    await request(pause, change(4, 2))
    await request(resume, change(4, 3))
    return image
  })
  assert.equal((await (await drawing.check()).json()).stage, 'paused')
  assert.partialDeepStrictEqual(await drawing.p.scanner(), { remaining: 5, used: 0 })
  const fresh = await scan()
  await deliver(fresh)
  assert.ok(await cardFor(fresh))
  assert.equal(
    sql(
      "select count(*) from public.catalog_availability_events where species_id=:'a' and result='applied'",
    ),
    '4',
  )
  const logs = (filters: Record<string, string>) => activity('admin=' + token, { actor, ...filters })
  for (const action of ['pause', 'resume', 'rollback']) {
    const events = await logs({ action })
    assert.deepEqual(new Set(events.items.map((row) => row.success)), new Set([true, false]))
  }
  assert.partialDeepStrictEqual((await logs({ object: rollback.id })).items, [
    { action: 'rollback', base: 2, target: 1, object: 'v3', success: true },
  ])
  assert.equal((await logs({ object: failed.id })).items[0]!.outcome, 'failed')
  assert.equal((await logs({ object: single.id })).items[0]!.outcome, 'published')
  const invalidObject = change(4)
  await request('species/654321/pause', invalidObject, 404)
  assert.partialDeepStrictEqual((await logs({ object: invalidObject.requestId })).items, [
    { action: 'pause', outcome: 'missing', object: null },
  ])
  localSql("delete from public.catalog_availability_events where request_id=:'id'", {
    id: invalidObject.requestId,
  })
  const head = await logs({})
  const tail = await logs({ page: '2' })
  assert.equal(head.items.length, 8)
  assert.ok(
    tail.items.length > 0 && tail.items.every((row) => head.items.every((first) => first.id !== row.id)),
  )
  const terminal = [delayed, withdrawn, drawing]
  const photos = terminal.map((job) =>
    localSql(
      `update public.scan_tasks set settled_at='2021-01-01Z'
    where observation_id=:'id' and stage='paused';
    update public.scan_calls set created_at='2021-01-01Z' where observation_id=:'id';
    update public.player_scans set received_at='2021-01-01Z',released_at='2021-01-01Z'
      where id=:'id' returning photo_key`,
      { id: job.id },
    ),
  )
  for (const job of [deletedFirst, pausedFirst]) {
    localSql(`update public.player_deletions set requested_at='2021-01-01Z' where player_id=:'owner'`, {
      owner: job.p.id,
    })
  }
  await cleanPrivateAssets(admin, '2021-01-01T21:59:59.999Z')
  for (const key of photos) assert.ok(await privatePhotos().find(key))
  for (const job of [deletedFirst, pausedFirst]) {
    assert.equal(
      localSql(
        `select s.player_id is null, d.cleaned_at is not null, c.actual_micros is null
      from public.player_scans s join public.scan_calls c on c.observation_id=s.id
      cross join public.player_deletions d where s.id=:'id' and d.player_id=:'owner'`,
        { id: job.id, owner: job.p.id },
      ),
      't|t|t',
    )
  }
  await cleanPrivateAssets(admin, '2021-01-01T22:00:00Z')
  for (const key of photos) assert.equal(await privatePhotos().find(key), null)
  assert.deepEqual(await image(), original)
  sql(`update public.catalog_availability_events set finished_at='2021-01-01Z' where species_id in (:'a',:'b');
    update public.catalog_releases set finished_at='2021-01-01Z'
      where finished_at is not null and manifest ? :'a'`)
  assert.equal((await logs({ object: rollback.id })).total, 0)
  assert.equal((await logs({ object: a, action: 'pause' })).total, 0)
  const availability = () =>
    sql(`select count(*) filter(where result='applied'),count(administrator),
    count(*) filter(where result<>'applied')>0 from public.catalog_availability_events where species_id in (:'a',:'b')`)
  const versions = await request('releases')
  const pauseReceipt = await request(pause, pauseRequest)
  await cleanPrivateAssets(admin, '2021-12-31T23:59:59.999Z')
  assert.match(availability(), /^4\|[1-9]\d*\|t$/)
  assert.equal((await request('operations/' + failed.id)).status, 'failed')
  await cleanPrivateAssets(admin, '2022-01-01T00:00:00Z')
  assert.equal(availability(), '4|0|f')
  await request('operations/' + failed.id, undefined, 404)
  assert.deepEqual(await request('releases'), versions)
  assert.deepEqual(await request(pause, pauseRequest), pauseReceipt)
  await request(pause, pauseRequest, 409, other)
  await request(resume, pauseRequest, 409)
  await request(pause, change(4, 0), 409)
  assert.deepEqual((await request('releases/' + rollback.id)).manifest, restored.manifest)
  await request(pause, change(4, 4))
  assert.equal(
    (await request('releases')).availability.find((r: { id: string }) => r.id === a).revision,
    5,
  )
  assert.equal(
    localSql(
      `select count(*) from public.scan_calls where observation_id=:'id' and actual_micros is null`,
      { id: withdrawn.id },
    ),
    '1',
  )
  await admin
    .rpc('record_scan_invoice', {
      task: withdrawn.id,
      ref: withdrawn.id + '/identification',
      provider: 'synthetic',
      units: { requests: 1 },
      amount: 1000,
    })
    .throwOnError()
  assert.equal(
    localSql(
      `select micros,reconciled_at is not null from public.scan_reservations where observation_id=:'id'`,
      { id: withdrawn.id },
    ),
    '1000|t',
  )
  sql("delete from public.admin_grants where email=:'email'")
  await request(lookup, undefined, 401)
  await publish(single, 401)
})
