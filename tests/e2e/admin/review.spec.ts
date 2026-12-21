import { visibility } from './visibility'
import { openSpeciesMenu } from './species-menu'
import { expect, test } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import sharp from 'sharp'
import { adminCode } from '../../helpers/mail'

test.use({ baseURL: 'http://127.0.0.1:3048', viewport: { width: 1440, height: 960 } })

test('species review validates independent samples and six bilingual previews before single-species publication', async ({
  page,
}) => {
  const { localSql } = await import('../../fixtures/services')
  const priorRelease = localSql(
    "select release_id from public.published_scan_species where source_ids=array['fixture:cat']",
  )
  const email = randomUUID() + '@example.test'
  const id = randomUUID()
  const url = process.env.NEXT_PUBLIC_API_URL + '/v1/admin/drafts/' + id
  const headers = { Origin: 'http://127.0.0.1:3048' }
  const read = async () => (await page.request.get(url + '/review', { headers })).json()
  const post = async (path: string, data: object, status = 200) => {
    const response = await page.request.post(url + path, { headers, data })
    expect(response.status()).toBe(status)
    return response.json()
  }
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const source = {
    provider: 'gbif',
    externalId: '900088',
    url: 'https://www.gbif.org/species/900088',
    version: 'v1',
    date: '2026-12-19',
    license: 'CC0',
    attribution: 'Fixture',
    processing: 'Verified',
  }
  const name = { en: 'Domestic Cat', zh: '家猫' }
  const content = {
    categoryId: 'mammals',
    name,
    rarity: 'rare',
    stats: [58, 62, 44, 86, 65, 70],
    introduction: { en: 'Domestic cats are agile hunters.', zh: '家猫。' },
    trait: { en: 'Orange stripes', zh: '橙色条纹' },
    facts: Array.from({ length: 5 }, (_, i) => ({ en: 'Fact ' + i, zh: '知识' + i })),
    clues: Array.from({ length: 3 }, (_, i) => ({ en: 'Clue ' + i, zh: '线索' + i })),
  }
  const checks = {
    identity: true,
    translations: true,
    scores: true,
    artwork: true,
    similar: true,
    rights: true,
    glyphs: true,
    previews: true,
  }
  const samples = {
    appearance: 'a'.repeat(64),
    pose: 'b'.repeat(64),
    lighting: 'c'.repeat(64),
    similar: 'd'.repeat(64),
  }
  const approval = {
    version: 1,
    assets: 0,
    revision: 0,
    requestId: randomUUID(),
    outcome: 'approve',
    checks,
    samples,
    reference: 'Controlled test',
  }
  const png = (background: string) =>
    sharp({ create: { width: 64, height: 64, channels: 3, background } })
      .png()
      .toBuffer()
  const save = async (version: number, fields: object) => {
    const response = await page.request.patch(url, { headers, data: { version, content: fields } })
    expect(response.status()).toBe(200)
  }
  localSql(
    `insert into public.admin_grants(email) values (:'email');
 insert into public.catalog_drafts(species_id,scientific_name,synonyms,source)
 values(:'id','Fixture review',array['Fixture alias'],:'source'::jsonb)`,
    { email, id, source: JSON.stringify(source) },
  )
  try {
    expect(
      (
        await page.request.get(process.env.NEXT_PUBLIC_API_URL + '/v1/admin/rarity-suggestions', {
          headers,
        })
      ).status(),
    ).toBe(401)
    expect((await page.request.get(url + '/review', { headers })).status()).toBe(401)
    await page.goto('/')
    await page.getByLabel('Email', { exact: true }).fill(email)
    await button('Send code').click()
    await expect(page.getByLabel('Email code')).toBeVisible()
    await page.getByLabel('Email code').fill(await adminCode(email))
    await openSpeciesMenu(page)
    await save(0, { ...content, name: { zh: '家猫', en: ' ' }, trait: { zh: '�', en: 'Fixture' } })
    expect((await post('/review', approval)).blockers).toEqual(
      expect.arrayContaining(['glyphs', 'language', 'rights', 'artwork']),
    )
    expect((await read()).revision).toBe(0)
    await save(1, content)
    await post('/assets', {
      version: 0,
      action: 'upload',
      illustration: (await png('orange')).toString('base64'),
      silhouette: (await png('black')).toString('base64'),
    })
    await post('/assets', {
      version: 1,
      action: 'select',
      rights: 'Original fixture',
      original: true,
      matches: true,
      recognizable: true,
    })
    expect(await post('/review', approval, 409)).toMatchObject({ version: 2, assets: 2, revision: 0 })
    const candidate = { ...approval, version: 2, assets: 2 }
    await post('/review', { ...candidate, checks: { ...checks, glyphs: false } }, 400)
    await post('/review', { ...candidate, samples: { ...samples, similar: samples.pose } }, 400)
    localSql(
      `insert into public.catalog_drafts(species_id,scientific_name,synonyms,source)
 values(:'id'||'-peer','Fixture other',array['Fixture alias'],:'source'::jsonb)`,
      {
        id,
        source: JSON.stringify({
          ...source,
          externalId: '900089',
          url: 'https://www.gbif.org/species/900089',
        }),
      },
    )
    expect((await post('/review', candidate)).blockers).toContain('mapping')
    localSql("delete from public.catalog_drafts where species_id=:'id'||'-peer'", { id })
    const wrong = {
      ...candidate,
      requestId: randomUUID(),
      outcome: 'misissued',
      checks: { ...checks, similar: false },
    }
    expect(await post('/review', wrong)).toMatchObject({ revision: 1, retest: true, receipt: wrong })
    expect(await post('/review', wrong)).toMatchObject({ revision: 1, retest: true, receipt: wrong })
    await post('/review', { ...wrong, reference: 'Changed' }, 409)
    await post('/review', candidate, 409)
    expect((await post('/review', { ...candidate, revision: 1 })).blockers).toContain('correction')
    await save(2, { ...content, trait: { en: 'Orange and white', zh: '白色' } })
    expect((await post('/review', { ...candidate, version: 3, revision: 1 })).blockers).toContain(
      'reused',
    )
    await page
      .getByRole('row')
      .filter({ hasText: 'Fixture review' })
      .getByRole('button', { name: 'Edit' })
      .click()
    await button('Preview').click()
    await expect(button('Approve and publish')).toBeDisabled()
    await expect(button('Reference material')).toHaveCount(0)
    await expect(page).toHaveURL(/\/preview\?.*surface=card/)
    await button('Share PNG').click()
    await button('Simplified Chinese').click()
    await button('Test samples').click()
    await expect(page).toHaveURL(/\/preview\?.*lang=zh.*surface=share.*panel=samples/)
    await page.reload()
    await expect(button('Test samples')).toHaveAttribute('aria-pressed', 'true')
    await expect(button('Simplified Chinese')).toHaveAttribute('aria-pressed', 'true')
    await expect(page.locator('canvas')).toHaveAttribute('height', '1600')
    await button('Review checklist').click()
    await expect(page.getByText('1/6', { exact: true })).toBeVisible()
    await button('Edit draft').click()
    await button('English').click()
    await button('Preview').click()
    await expect(page.getByText('OVR 64')).toBeVisible()
    await expect(page.getByText('1/6', { exact: true })).toBeVisible()
    await button('Dex tile').click()
    await expect(page.locator('[data-preview] [tabindex]')).toHaveCSS('scrollbar-width', 'none')
    await expect(page.locator('[data-preview] [inert] span').first()).not.toHaveCSS('overflow', 'auto')
    await expect(page.locator('article').nth(1)).toContainText('???')
    await expect(page.locator('article').nth(1)).not.toContainText(name.en)
    await expect(page.locator('article').first()).toContainText(name.en)
    await button('Share PNG').click()
    await expect(page.locator('canvas')).toHaveAttribute('height', '1600')
    await button('Simplified Chinese').click()
    await expect(page.locator('canvas')).toHaveAttribute('width', '1200')
    await button('Dex tile').click()
    await expect(page.locator('article').first()).toContainText(name.zh)
    await button('Individual card').click()
    await expect(page.getByText('6/6', { exact: true })).toBeVisible()
    await expect(page.locator('[data-preview]').getByRole('heading', { name: name.zh })).toBeVisible()
    await button('Test samples').click()
    for (const [i, color] of ['orange', 'black', 'blue', 'red'].entries()) {
      await page
        .locator('input[type=file]')
        .nth(i)
        .setInputFiles({ name: 'sample.png', mimeType: 'image/png', buffer: await png(color) })
    }
    await expect(button('Inspect')).toHaveCount(4)
    await page.getByLabel(/Test report ID/).fill('Local run 88, Fixture other, no wrong cards')
    await button('Review checklist').click()
    for (const check of await page.getByRole('checkbox').all()) await check.check()
    await visibility(page, true)
    await expect(page.getByRole('checkbox')).toHaveCount(0)
    await visibility(page, false)
    await expect(button('Approve and publish')).toBeEnabled()
    await button('Approve and publish').click()
    await expect(page.getByRole('dialog')).toContainText('Confirm publication')
    expect(await read()).toMatchObject({
      current: true,
      revision: 2,
      retest: false,
      decision: { outcome: 'approve', version: 3, assets: 2 },
    })
    expect(
      localSql("select count(*) from public.published_scan_species where species_id=:'id'", { id }),
    ).toBe('0')
    const dialog = page.getByRole('dialog')
    await expect(dialog).toContainText('New species')
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    await visibility(page, true)
    await expect(button('Continue publishing')).toHaveCount(0)
    await visibility(page, false)
    await button('Continue publishing').click()
    await expect(dialog).toContainText('Confirm publication')
    const confirmed = (await read()).decision
    const { range } = await import('../../helpers/map')
    const attach = {
      version: 2,
      action: 'range',
      verified: true,
      record: {
        url: 'https://example.test',
        version: 'test',
        date: '2026-12-19',
        license: 'CC0',
        attribution: 'Synthetic',
        processing: 'Fixture',
      },
      geojson: JSON.stringify({
        ...range,
        properties: { ...range.properties, precision: { zh: '□', en: 'Approximate' } },
      }),
    }
    await post('/assets', attach)
    await dialog.getByRole('button', { name: 'Confirm publication' }).click()
    await expect(dialog).toContainText('Publication blocked')
    await dialog.getByRole('button', { name: 'Edit draft' }).click()
    await expect(page).toHaveURL(new RegExp('/species/catalog/' + id + '/edit\\?'))
    await expect(page.getByLabel('Introduction')).toBeEditable()
    const next = { ...confirmed, revision: 2, assets: 3, requestId: randomUUID() }
    expect((await post('/review', next)).blockers).toContain('glyphs')
    expect(await post('/review', confirmed)).toMatchObject({
      current: false,
      revision: 2,
      assets: 3,
      receipt: confirmed,
    })
    await post('/assets', { version: 3, action: 'hide' })
    expect(await read()).toMatchObject({ current: false, blockers: [] })
    expect(await post('/review', { ...next, assets: 4, requestId: randomUUID() })).toMatchObject({
      current: true,
      revision: 3,
    })
    expect(await post('/review', wrong)).toMatchObject({
      revision: 3,
      retest: false,
      receipt: wrong,
      decision: { outcome: 'approve' },
    })
    await post('/assets', { ...attach, version: 4, geojson: JSON.stringify(range) })
    await openSpeciesMenu(page)
    await page.route(
      url + '/assets',
      async (route) => {
        const response = await route.fetch()
        const state = await response.json()
        state.distribution.geojson = null
        await route.fulfill({ response, json: state })
      },
      { times: 1 },
    )
    await page.reload()
    await openSpeciesMenu(page)
    await page
      .getByRole('row')
      .filter({ hasText: 'Fixture review' })
      .getByRole('button', { name: 'Edit' })
      .click()
    await button('Preview').click()
    await expect(page.getByText('Map unavailable. Reopen the draft or hide the map.')).toBeVisible()
    await expect(page.getByText('0/6', { exact: true })).toBeVisible()
    await expect(button('Approve and publish')).toBeDisabled()
    await page.reload()
    await openSpeciesMenu(page)
    await page
      .getByRole('row')
      .filter({ hasText: 'Fixture review' })
      .getByRole('button', { name: 'Edit' })
      .click()
    await button('Preview').click()
    await expect(page.getByText('Fixture atlas · Predicted overview')).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Human review' })).toBeVisible()
    await page.locator('summary').filter({ hasText: 'Last decision' }).click()
    await expect(page.locator('details').getByText('Verified', { exact: true })).toHaveCount(8)
    await expect(page.getByText('1/6', { exact: true })).toBeVisible()
    await post('/review', { ...next, requestId: randomUUID(), revision: 3, assets: 5 })
    localSql(
      `insert into public.catalog_releases(publisher,base_version,selection,previous,manifest,status,finished_at)
    select (select id from public.admin_grants where email=:'email'),0,
      jsonb_build_array(jsonb_build_object('id',species_id,'revision',1)),'{}',
      jsonb_build_object(species_id,to_jsonb(s)-'release_id'),'published',now()
    from public.published_scan_species s where source_ids=array['fixture:cat']`,
      { email },
    )
    await page.reload()
    await button('Continue publishing').click()
    const release = process.env.NEXT_PUBLIC_API_URL + '/v1/admin/releases'
    let writes = 0
    await page.route(release, async (route) => {
      if (route.request().method() !== 'POST') return route.continue()
      writes++
      await route.fetch()
      await route.abort()
    })
    await dialog.getByRole('button', { name: 'Confirm publication' }).click()
    await expect(dialog).toContainText('The result is unknown')
    await button('Check request').click()
    await expect(dialog).toContainText('Published version 2')
    await button('Back to list').click()
    const published = page.getByRole('row').filter({ hasText: 'Fixture review' })
    await published.getByRole('button', { name: 'Pause collection' }).click()
    await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused()
    await dialog.getByRole('button', { name: 'Pause collection' }).click()
    await published.getByRole('button', { name: 'Resume collection' }).click()
    await dialog.getByRole('button', { name: 'Resume collection' }).click()
    await expect(published.getByRole('button', { name: 'Pause collection' })).toBeVisible()
    await expect(published).toContainText('Published')
    await published.getByRole('button', { name: 'View' }).click()
    await button('Sources & range').click()
    await expect(page.getByRole('link', { name: source.url })).toBeVisible()
    expect(writes).toBe(1)
    await page.unroute(release)
    const admin = process.env.NEXT_PUBLIC_API_URL + '/v1/admin/'
    // Rollback remains a backend operation. Check idempotency and recovery without a menu.
    const rollback = { base: 2, target: 1 }
    const ticket = await (
      await page.request.post(admin + 'rollback-previews', { headers, data: rollback })
    ).json()
    expect(ticket.status).toBe('preview')
    const undo = async () =>
      (
        await page.request.post(admin + 'rollbacks', {
          headers,
          data: { ...rollback, id: ticket.id, confirmed: true },
        })
      ).json()
    expect(await undo()).toMatchObject({ status: 'published', active: 3 })
    expect(await undo()).toMatchObject({ status: 'published', active: 3 })
    expect(
      await (await page.request.get(admin + 'operations/' + ticket.id, { headers })).json(),
    ).toMatchObject({ status: 'published', active: 3 })
    const suggestions = admin + 'rarity-suggestions'
    const publish = async (base: number, revision: number) => {
      const data = { base, selection: [{ id, revision }] }
      const preview = await (
        await page.request.post(admin + 'release-previews', { headers, data })
      ).json()
      expect(preview.status).toBe('preview')
      const result = await page.request.post(release, {
        headers,
        data: { ...data, confirmed: true, id: preview.id },
      })
      expect(await result.json()).toMatchObject({ status: 'published' })
    }
    await publish(3, 4)
    const { player } = await import('../../fixtures/player')
    const { collectedCard } = await import('../../fixtures/collection')
    const first = player()
    const other = player()
    const old = { species: id, rarity: 'rare' } as const
    const card = collectedCard(first, old)
    const finders = async () => {
      const rows = await (await page.request.get(suggestions, { headers })).json()
      return rows.find((row: { record: { speciesId: string } }) => row.record.speciesId === id)
    }
    expect(await finders()).toMatchObject({
      finders: 1,
      cards: 1,
      current: 'rare',
      difficulty: null,
      suggested: 'rare',
    })
    const deletion = await first.request(
      'cards/' + card + '?confirm=delete&copies=1&requestId=' + randomUUID(),
      undefined,
      first.id,
      'DELETE',
    )
    expect(deletion.status).toBe(200)
    expect(await finders()).toMatchObject({ finders: 1, cards: 0 })
    collectedCard(first, old)
    collectedCard(first, old)
    expect(await finders()).toMatchObject({ finders: 1, cards: 2 })
    const automatic = collectedCard(other, { ...old, deadline: new Date().toISOString() })
    const history = () =>
      localSql(
        "select card_id,category_id,method from public.first_discoveries where species_id=:'id' order by method",
        { id },
      )
    expect(history()).toBe(automatic + '|mammals|automatic\n' + card + '|mammals|manual')
    localSql(
      `insert into public.catalog_generations(editor,request_id,species_id,request,version,scientific_name,
      source,preset,attempt,work,status,suggestions)
      select gen_random_uuid(),gen_random_uuid(),species_id,'{}',1,scientific_name,source,'{}',1,'text','complete',
        '{"scores":{"weighted":1.45,"rarity":"common"}}' from public.catalog_drafts where species_id=:'id'`,
      { id },
    )
    const row = await finders()
    expect(row).toMatchObject({
      finders: 2,
      cards: 3,
      current: 'rare',
      suggested: 'common',
      difficulty: 1.45,
      version: 3,
    })
    const proposal = { version: 3, releaseId: row.releaseId, rarity: 'common' }
    const propose = (data: object) => page.request.post(suggestions + '/' + id, { headers, data })
    expect((await propose({ ...proposal, releaseId: randomUUID() })).status()).toBe(409)
    await openSpeciesMenu(page)
    await expect(published.getByRole('cell', { name: '2', exact: true })).toBeVisible()
    for (const term of ['Fixture review', 'Missing species']) {
      await page.getByLabel('Search catalog').fill(term)
      await button('Search').click()
      await expect(page.locator('tbody tr')).toHaveCount(term === 'Fixture review' ? 1 : 0)
      await page.getByRole('button', { name: /Finders/ }).click()
      const tip = page.getByRole('tooltip')
      await expect(tip).toContainText('first valid save')
      await expect(tip).toBeInViewport({ ratio: 1 })
      await page.keyboard.press('Escape')
      await expect(tip).toBeHidden()
    }
    await button('Clear filters').click()
    await expect(button('Adjust rarity')).toHaveCount(0)
    await published.getByRole('button', { name: 'Edit' }).click()
    await page.getByLabel('Current tier').selectOption('common')
    await button('Save draft').click()
    await expect(button('Save draft')).toBeDisabled()
    await expect(page.getByText('Saved', { exact: true })).toBeVisible()
    expect((await propose(proposal)).status()).toBe(409)
    expect(await finders()).toMatchObject({ version: 4, pending: true, current: 'rare' })
    expect(await read()).toMatchObject({ version: 4, current: false })
    const draft = await (await page.request.get(url, { headers })).json()
    expect(draft.content).toEqual({
      ...content,
      trait: { en: 'Orange and white', zh: '白色' },
      rarity: 'common',
    })
    await button('Preview').click()
    await expect(page.getByRole('heading', { name: 'Human review' })).toBeVisible()
    await expect(button('Approve and publish')).toBeDisabled()
    await save(4, { ...draft.content, categoryId: 'others' })
    expect(
      await post('/review', { ...next, version: 5, assets: 5, revision: 4, requestId: randomUUID() }),
    ).toMatchObject({ current: true, revision: 5 })
    expect(await finders()).toMatchObject({ current: 'rare' })
    await publish(4, 5)
    expect(await finders()).toMatchObject({ current: 'common', finders: 2, cards: 3, pending: false })
    expect(history()).toBe(automatic + '|mammals|automatic\n' + card + '|mammals|manual')
    expect(await (await other.request('growth')).json()).toMatchObject({
      cards: 1,
      rare: 1,
      totalXp: 90,
    })
    expect(await (await other.request('profile?section=rare')).json()).toMatchObject({
      total: 1,
      cards: [{ id: automatic, rarity: 'rare' }],
    })
    const scan = randomUUID()
    const issued = localSql(
      `insert into public.player_scans(id,player_id,instance_id,submission_id,received_at,
        photo_key,upload_sha256,upload_bytes,game_day,remaining)
      values(:'scan',:'owner',gen_random_uuid(),gen_random_uuid(),now(),'fixture/photo/'||:'scan',repeat('0',64),1,current_date,4);
      insert into public.scan_tasks(observation_id,stage,drawing,species_id,release_id,identification)
        select :'scan','identified','drawing',species_id,release_id,jsonb_build_object('scientificName',scientific_name)
        from public.published_scan_species where species_id=:'id';
      select public.advance_illustration(:'scan','ready','fixture/art/'||:'scan');
      select rarity from public.player_cards where observation_id=:'scan'`,
      { scan, owner: first.id, id },
    )
    expect(issued).toBe('common')
    const current = await finders()
    const revisions = await Promise.all(
      ['epic', 'rare'].map((rarity) =>
        propose({ version: current.version, releaseId: current.releaseId, rarity }),
      ),
    )
    expect(revisions.map((r) => r.status()).sort()).toEqual([200, 409])
    expect(await finders()).toMatchObject({ current: 'common', version: 6, pending: true })
  } finally {
    localSql(
      `delete from public.scan_pauses where species_id=:'id';
 delete from public.catalog_availability_events where species_id=:'id';
 delete from public.published_scan_species where species_id=:'id';
 update public.published_scan_species set release_id=:'priorRelease' where source_ids=array['fixture:cat'];
 delete from public.catalog_releases where publisher=(select id from public.admin_grants where email=:'email');
 delete from public.catalog_generations where species_id=:'id';
 delete from public.catalog_reviews where species_id=:'id';
 delete from public.catalog_asset_revisions where species_id=:'id';
 delete from public.catalog_revisions where species_id=:'id';
 delete from public.catalog_drafts where species_id in (:'id',:'id'||'-peer');
 delete from public.admin_grants where email=:'email'`,
      { id, email, priorRelease },
    )
  }
})
