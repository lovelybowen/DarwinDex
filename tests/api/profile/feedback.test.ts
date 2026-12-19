import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import sharp from 'sharp'
import { privatePhotos } from '../../../apps/api/src/infrastructure/photos.js'
import { player, readyCard } from '../../fixtures/player.js'
import { localSql } from '../../fixtures/services.js'
import { tickWithoutModels } from '../../helpers/player.js'

test('feedback validates text and live owned cards, retries once and never changes growth or scan balance', async () => {
  const { p, id, save } = await readyCard()
  const other = player()
  const general = { requestId: randomUUID(), message: '🐈'.repeat(500), attachments: [] }
  const linked = { ...general, requestId: randomUUID(), cardId: id }
  for (const extra of [
    { message: '' },
    { message: ' \n　' },
    { message: general.message + '字' },
    { latitude: 30 },
    { original: id },
  ]) {
    assert.equal((await p.request('feedback', { ...general, ...extra })).status, 400)
  }
  assert.equal((await p.request('feedback', linked)).status, 404)
  const source = 'cards/' + id + '/feedback-source'
  assert.equal((await p.request(source)).status, 404)
  await save()
  assert.equal((await other.request(source)).status, 404)
  const { cards } = await (await p.request('profile?section=cards')).json()
  assert.deepEqual(await (await p.request(source)).json(), { slot: cards[0].speciesId })
  assert.equal((await other.request('feedback', linked)).status, 404)
  assert.equal((await other.request('feedback', linked, p.id)).status, 403)
  const remaining = (await p.scanner()).remaining
  const xp = (await (await p.request('growth')).json()).totalXp
  for (const response of await Promise.all(
    [general, linked, linked].map((body) => p.request('feedback', body)),
  )) {
    assert.equal(response.status, 200)
    assert.deepEqual(await response.json(), { sent: true })
  }
  assert.equal((await p.request('feedback', { ...general, message: 'changed' })).status, 409)
  assert.equal(
    localSql(
      "select count(*),count(card_id),min(length(message)),min(card_id::text) from public.player_feedback where player_id=:'owner'",
      { owner: p.id },
    ),
    '2|1|500|' + id,
  )
  assert.equal((await p.scanner()).remaining, remaining)
  assert.equal((await (await p.request('growth')).json()).totalXp, xp)
  assert.equal(
    (
      await p.request(
        'cards/' + id + '?confirm=delete&copies=1&requestId=' + randomUUID(),
        undefined,
        p.id,
        'DELETE',
      )
    ).status,
    200,
  )
  assert.equal((await p.request('feedback', { ...linked, requestId: randomUUID() })).status, 404)
  assert.equal((await p.request('cards/' + id + '/original')).status, 404)
  assert.equal((await p.request(source)).status, 404)
  assert.equal((await p.request('feedback', linked)).status, 200)
  localSql("update public.players set disabled=true where id=:'owner'", { owner: p.id })
  assert.equal((await p.request('feedback', general)).status, 401)
})

test('feedback strips location, binds up to five fresh private images and expires them before the text', async () => {
  const p = player()
  const source = await sharp({ create: { width: 2000, height: 500, channels: 3, background: 'orange' } })
    .withExif({ IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '30/1 0/1 0/1' } })
    .jpeg()
    .toBuffer()
  assert.ok((await sharp(source).metadata()).exif)
  const jpeg = source.toString('base64')
  const path = 'feedback-attachments'
  assert.equal((await p.request(path, { jpeg: 'abcd' })).status, 400)
  const images: string[] = []
  for (let i = 0; i < 6; i++) {
    const res = await p.request(path, { jpeg })
    assert.equal(res.status, 200)
    images.push((await res.json()).id)
  }
  const key = 'feedback/' + p.id + '/' + images[0]
  const bytes = await privatePhotos().read(key)
  const meta = await sharp(bytes).metadata()
  assert.equal(meta.exif, undefined)
  assert.equal(meta.xmp, undefined)
  assert.equal(meta.width, 1600)
  const send = { message: 'Problem', requestId: randomUUID(), attachments: images.slice(0, 5) }
  assert.equal((await p.request('feedback', { ...send, message: ' ' })).status, 400)
  assert.equal((await player().request('feedback', send)).status, 400)
  assert.equal((await p.request('feedback', { ...send, attachments: images })).status, 400)
  assert.equal(
    (await p.request('feedback', { ...send, attachments: [images[0], images[0]] })).status,
    400,
  )
  assert.equal((await p.request('feedback', send)).status, 200)
  assert.equal((await p.request('feedback', { ...send, requestId: randomUUID() })).status, 400)
  assert.equal(
    localSql(
      "select count(*) from public.feedback_attachments a join public.player_feedback f using(player_id,request_id) where player_id=:'owner' and a.expires_at=f.created_at+interval '90 days' and f.expires_at=f.created_at+interval '365 days'",
      { owner: p.id },
    ),
    '5',
  )
  assert.equal(
    localSql(
      "select not has_table_privilege('authenticated','public.player_feedback','select') and not has_table_privilege('anon','public.feedback_attachments','select') and not has_function_privilege('authenticated','public.submit_feedback(uuid,text,uuid,text,uuid[],uuid)','execute')",
    ),
    't',
  )
  localSql("update public.feedback_attachments set expires_at=now() where player_id=:'owner'", {
    owner: p.id,
  })
  assert.equal(
    (await p.request('feedback', { ...send, requestId: randomUUID(), attachments: [images[5]] })).status,
    400,
  )
  await tickWithoutModels()
  assert.equal(await privatePhotos().find(key), null)
  assert.equal(
    localSql("select message from public.player_feedback where player_id=:'owner'", { owner: p.id }),
    'Problem',
  )
  localSql("update public.player_feedback set expires_at=now() where player_id=:'owner'", {
    owner: p.id,
  })
  await tickWithoutModels()
  assert.equal(
    localSql("select count(*) from public.player_feedback where player_id=:'owner'", { owner: p.id }),
    '0',
  )
})
