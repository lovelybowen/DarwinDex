import { cleanPrivateAssets } from '../../../apps/api/src/modules/retention/index.js'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID, createHmac } from 'node:crypto'
import { app, player, readyCard, deletionReview } from '../../fixtures/player.js'
import { privatePhotos } from '../../../apps/api/src/infrastructure/photos.js'
import { admin, localSql, sample } from '../../fixtures/services.js'
import { FeedbackPage } from '../../../packages/contracts/admin.js'
import { tickWithoutModels } from '../../helpers/player.js'

test('admin feedback enforces ownership, card deletion and separate image, text and account lifetimes', async () => {
  const { p, id, save } = await readyCard()
  await save()
  const email = p.id + '@example.test'
  const token = randomUUID()
  const hash = createHmac('sha256', process.env.SUPABASE_SERVICE_ROLE_KEY!)
    .update('admin-login:' + token)
    .digest('hex')
  const grant = () =>
    localSql(
      `insert into public.admin_grants(email) values(:'email');
    insert into public.admin_sessions(token_hash,grant_id,identity_id)
    select :'hash',id,:'owner' from public.admin_grants where email=:'email'`,
      { email, hash, owner: p.id },
    )
  grant()
  const read = (path: string, cookie = 'admin=' + token, origin = process.env.ADMIN_ORIGIN!) =>
    app.request('/v1/admin/feedback' + path, { headers: { origin, cookie } })
  const range = (player: string) =>
    '?' + new URLSearchParams({ player, from: '2020-01-01T00:00:00Z', until: '2100-01-01T00:00:00Z' })
  const list = async (owner = p.id) => FeedbackPage.parse(await (await read(range(owner))).json())
  const jpeg = (await sample()).photo.toString('base64')
  const upload = async () =>
    (await (await p.request('feedback-attachments', { jpeg })).json()).id as string
  const images = await Promise.all(Array.from({ length: 5 }, upload))
  const generalImage = await upload()
  const general = { requestId: randomUUID(), message: 'From Profile', attachments: [generalImage] }
  const card = { requestId: randomUUID(), message: 'From card', attachments: images, cardId: id }
  assert.equal((await p.request('feedback', general)).status, 200)
  assert.equal((await player().request('feedback', { ...general, attachments: [] })).status, 200)
  assert.equal((await p.request('feedback', card)).status, 200)
  assert.equal((await read(range(p.id), 'player=' + token)).status, 401)
  assert.equal((await read(range(p.id), 'admin=' + token, process.env.H5_ORIGIN)).status, 403)
  assert.equal((await read(range(p.id) + '&page=0')).status, 400)
  assert.equal((await read('?from=2026-12-01T00:00:00Z&until=2026-11-01T00:00:00Z')).status, 400)
  const { items, total } = await list(email.toUpperCase())
  assert.equal(total, 2)
  const [linked, profile] = items
  assert.ok(linked && profile && images[0])
  assert.equal(linked.card, id)
  assert.equal(profile.card, null)
  assert.deepEqual(
    linked.attachments.map((a) => a.id),
    images,
  )
  assert.doesNotMatch(JSON.stringify(items), /latitude|longitude|original|storage|requestId|photo_key/)
  const until = new URLSearchParams({ player: p.id, from: profile.createdAt, until: linked.createdAt })
  assert.deepEqual(FeedbackPage.parse(await (await read('?' + until)).json()).items, [profile])
  const path = (item: string, image: string) => '/' + item + '/attachments/' + image
  const old = path(linked.id, images[0])
  const res = await read(old)
  assert.equal(res.status, 200)
  assert.match(res.headers.get('cache-control')!, /no-store/)
  assert.equal(res.headers.get('content-type'), 'image/jpeg')
  assert.ok((await res.arrayBuffer()).byteLength)
  assert.equal((await read(path(profile.id, images[0]))).status, 404)
  assert.equal((await read(path(linked.id, await upload()))).status, 404)
  assert.equal((await read(old, '')).status, 401)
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
  assert.equal((await list()).items[0]?.card, 'deleted')
  assert.equal((await p.request('cards/' + id + '/original')).status, 404)
  assert.equal((await read(path(linked.id, id))).status, 404)
  assert.equal((await read(old)).status, 200)
  localSql("update public.feedback_attachments set expires_at=now() where request_id=:'request'", {
    request: card.requestId,
  })
  assert.equal((await read(old)).status, 404)
  await tickWithoutModels()
  const expired = (await list()).items[0]
  assert.ok(expired)
  assert.equal(expired.message, card.message)
  assert.equal(expired.attachmentCount, 5)
  assert.deepEqual(expired.attachments, [])
  assert.equal((await read(old)).status, 404)
  localSql("update public.player_feedback set expires_at=now() where request_id=:'request'", {
    request: card.requestId,
  })
  assert.deepEqual((await list()).items, [profile])
  const remaining = path(profile.id, generalImage)
  assert.equal((await read(remaining)).status, 200)
  localSql("delete from public.admin_grants where email=:'email'", { email })
  assert.equal((await read(range(p.id))).status, 401)
  assert.equal((await read(remaining)).status, 401)
  grant()
  assert.equal((await read(remaining)).status, 200)
  const draft = await upload()
  const draftKey = 'feedback/' + p.id + '/' + draft
  localSql("update public.feedback_attachments set expires_at='2021-01-02Z' where id=:'draft'", {
    draft,
  })
  await cleanPrivateAssets(admin, '2021-01-01T21:59:59.999Z')
  assert.ok(await privatePhotos().find(draftKey))
  await cleanPrivateAssets(admin, '2021-01-01T22:00:00Z')
  assert.equal(await privatePhotos().find(draftKey), null)
  const timed = { ...general, requestId: randomUUID(), attachments: [await upload()] }
  assert.equal((await p.request('feedback', timed)).status, 200)
  const attachment = 'feedback/' + p.id + '/' + timed.attachments[0]
  localSql(
    `update public.player_feedback set created_at='2021-01-01Z',expires_at='2022-01-01Z'
      where request_id=:'request';
    update public.feedback_attachments set expires_at='2021-01-01Z'::timestamptz+interval '90 days'
      where request_id=:'request'`,
    { request: timed.requestId },
  )
  await cleanPrivateAssets(admin, '2021-03-31T23:59:59.999Z')
  assert.ok(await privatePhotos().find(attachment))
  await cleanPrivateAssets(admin, '2021-04-01T00:00:00Z')
  assert.equal(await privatePhotos().find(attachment), null)
  await cleanPrivateAssets(admin, '2021-12-31T23:59:59.999Z')
  const text = () =>
    localSql("select message from public.player_feedback where request_id=:'request'", {
      request: timed.requestId,
    })
  assert.equal(text(), timed.message)
  await cleanPrivateAssets(admin, '2022-01-01T00:00:00Z')
  assert.equal(text(), '')
  const decision = await deletionReview(p)
  assert.equal((await p.request('account/deletions', decision)).status, 204)
  assert.equal((await p.request('session')).status, 401)
  assert.equal(
    localSql("select retain_admin_identity from public.player_deletions where player_id=:'id'", {
      id: p.id,
    }),
    't',
  )
  assert.equal((await list()).total, 0)
  assert.equal((await read(remaining)).status, 404)
  localSql("update public.player_deletions set requested_at='2021-01-01Z' where player_id=:'id'", {
    id: p.id,
  })
  assert.equal(await cleanPrivateAssets(admin, '2021-01-02T00:00:00Z'), 0)
  assert.equal(await privatePhotos().find('feedback/' + p.id + '/' + generalImage), null)
  assert.equal((await list()).total, 0)
  assert.equal((await read(remaining)).status, 404)
  assert.equal(
    localSql("select count(*) from public.player_admissions where email=:'email'", { email }),
    '0',
  )
  localSql("delete from public.admin_grants where email=:'email'", { email })
})
