import { activity } from '../../helpers/activity.js'
import { controlledScans } from '@darwindex/ai/controlled-scans'
import { privatePhotos } from '../../../apps/api/src/infrastructure/photos.js'
import { identifyScan, illustrateScan } from '../../../apps/api/src/modules/scans/index.js'
import { reconcileFee } from '../../../apps/api/src/modules/billing/index.js'
import { admin, sample, localSql } from '../../fixtures/services.js'
import { player, readyCard } from '../../fixtures/player.js'
import { offlineTick } from '../../helpers/player.js'
import { adminCode, playerCode, deletionCode } from '../../helpers/mail.js'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { test } from 'node:test'
import { createApp } from '../../../apps/api/src/app.js'

async function withRegistrationClosed(check: () => Promise<void>) {
  const changed = localSql(
    'update public.player_registration set enabled=false where enabled returning singleton',
  )
  try {
    await check()
  } finally {
    if (changed === 't') localSql('update public.player_registration set enabled=true')
  }
}

function login() {
  const email = randomUUID() + '@example.test'
  let now = Date.now()
  const app = createApp(undefined, () => now)
  const post = (step: string, body: object) =>
    app.request('/v1/player/auth/' + step, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
  let challengeId: string
  const send = async (values = {}) => {
    const response = await post('challenges', { email, language: 'en', agreed: true, ...values })
    if (response.ok) challengeId = (await response.clone().json()).challengeId
    return response
  }
  return {
    app,
    send,
    email,
    advance: (ms: number) => {
      now += ms
    },
    verify: (code: string, timeZone?: string, id = challengeId) =>
      post('sessions', { email, challengeId: id, agreed: true, code, timeZone }),
  }
}

test('only an explicit adult declaration and agreement can request a player code', async () => {
  const { send } = login()
  for (const agreed of [false, undefined]) assert.equal((await send({ agreed })).status, 400)
  assert.equal((await send({ admitted: true })).status, 400)
  assert.equal((await send()).status, 200)
})

test('concurrent sends, resend at 60 seconds, replacement and 5 wrong guesses', async () => {
  const { send, email, advance, verify } = login()
  assert.deepEqual((await Promise.all([send(), send()])).map((r) => r.status).sort(), [200, 429])
  const first = await playerCode(email)
  advance(59999)
  assert.equal((await send()).status, 429)
  advance(1)
  assert.equal((await send()).status, 200)
  const current = await playerCode(email)
  for (let i = 1; i <= 5; i++)
    assert.partialDeepStrictEqual(await (await verify(first)).json(), {
      code: i === 5 ? 'expired_code' : 'wrong_code',
      retryable: i < 5,
    })
  assert.partialDeepStrictEqual(await (await verify(current)).json(), {
    code: 'expired_code',
    retryable: false,
  })
  advance(60000)
  assert.equal((await send()).status, 200)
  advance(600000)
  assert.partialDeepStrictEqual(await (await verify(await playerCode(email))).json(), {
    code: 'expired_code',
    retryable: false,
  })
})

test('a verified player gets one profile and keeps the registration time zone when registration closes', async () => {
  const player = login()
  const { email, send, advance, verify } = player
  localSql("insert into public.player_admissions(email) values (:'email')", { email })
  assert.equal((await send()).status, 200)
  const code = await playerCode(email)
  const responses = await Promise.all([verify(code, 'Asia/Tokyo'), verify(code, 'Asia/Tokyo')])
  assert.deepEqual(responses.map((r) => r.status).sort(), [200, 422])
  const response = responses.find((r) => r.ok)!
  const { player: profile, expiresAt } = await response.json()
  assert.ok(Date.parse(expiresAt) > Date.now())
  assert.equal(profile.email, email)
  assert.equal(profile.timeZone, 'Asia/Tokyo')
  assert.ok(profile.nickname && profile.id)
  assert.equal(profile.avatar, 'fox')
  assert.match(response.headers.get('set-cookie')!, /HttpOnly/)
  advance(60000)
  await checkIndependentLogins(player, profile)
})

async function checkIndependentLogins(
  { app, email, send, verify }: ReturnType<typeof login>,
  profile: { id: string },
) {
  localSql("insert into public.admin_grants(email) values (:'email')", { email })
  const origin = process.env.ADMIN_ORIGIN!
  const adminPost = (step: string, body: object) =>
    app.request('/v1/admin/auth/' + step, {
      method: 'POST',
      headers: { origin, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, ...body }),
    })
  const check = (response: Response, status: number) => {
    assert.equal(response.status, status)
    assert.equal(response.headers.get('cache-control'), 'private, no-store')
    if (!response.ok) assert.equal(response.headers.get('set-cookie'), null)
  }
  await withRegistrationClosed(async () => {
    const playerChallenge = await send({ email: email.toUpperCase() })
    check(playerChallenge, 200)
    const playerOtp = await playerCode(email)
    const adminChallenge = await adminPost('challenges', { language: 'en' })
    check(adminChallenge, 200)
    const adminOtp = await adminCode(email)
    const { challengeId } = await adminChallenge.json()
    const adminVerify = (code: string) => adminPost('sessions', { challengeId, code })
    const { challengeId: playerChallengeId } = await playerChallenge.json()
    for (const foreign of [
      await adminPost('sessions', { challengeId: playerChallengeId, code: playerOtp }),
      await verify(adminOtp, undefined, challengeId),
    ]) {
      check(foreign, 422)
      assert.equal((await foreign.json()).code, 'expired_code')
    }
    const wrongPlayer = await verify(adminOtp)
    const wrongAdmin = await adminVerify(playerOtp)
    for (const denied of [wrongPlayer, wrongAdmin]) {
      check(denied, 422)
      assert.equal((await denied.json()).code, 'wrong_code')
    }
    const [player, admin] = await Promise.all([verify(playerOtp, 'Europe/Paris'), adminVerify(adminOtp)])
    check(player, 200)
    check(admin, 200)
    assert.deepEqual((await player.json()).player, profile)
    assert.equal((await admin.json()).email, email)
    assert.equal(
      localSql(
        `select count(*) from public.players p join public.admin_sessions a using (identity_id)
         where p.id=:'id'`,
        { id: profile.id },
      ),
      '1',
    )
    const playerCookie = player.headers.get('set-cookie')!.split(';')[0]!
    const adminCookie = admin.headers.get('set-cookie')!.split(';')[0]!
    const playerSession = (cookie: string) => app.request('/v1/player/session', { headers: { cookie } })
    const adminSession = (cookie: string) =>
      app.request('/v1/admin/session', { headers: { cookie, origin } })
    check(await playerSession(adminCookie.replace('admin=', 'player=')), 401)
    check(await adminSession(playerCookie.replace('player=', 'admin=')), 401)
    check(await adminSession(adminCookie), 200)
    localSql("delete from public.admin_grants where email=:'email'", { email })
    check(await adminSession(adminCookie), 401)
    const restored = await playerSession(playerCookie)
    check(restored, 200)
    assert.deepEqual((await restored.json()).player, profile)
  })
}

test('email proof cannot replace admission or override the current registration switch', async () => {
  const { email, send, advance, verify, app } = login()
  const signIn = async () => {
    assert.equal((await send()).status, 200)
    const response = await verify(await playerCode(email), 'Bad/Zone')
    advance(60000)
    return response
  }
  const denied = await signIn()
  assert.equal(denied.headers.get('set-cookie'), null)
  assert.partialDeepStrictEqual(await denied.json(), { code: 'not_admitted', retryable: false })
  localSql("insert into public.player_admissions(email) values (:'email')", { email })
  assert.equal((await send()).status, 200)
  await withRegistrationClosed(async () => {
    assert.partialDeepStrictEqual(await (await verify(await playerCode(email))).json(), {
      code: 'registration_closed',
      retryable: false,
    })
  })
  advance(60000)
  const ok = await signIn()
  const { player: profile } = await ok.json()
  assert.equal(profile.timeZone, 'UTC')
  const cookie = ok.headers.get('set-cookie')!.split(';')[0]!
  for (const credential of [cookie, cookie.replace('player=', 'admin=')]) {
    const response = await app.request('/v1/admin/session', {
      headers: { cookie: credential, origin: process.env.ADMIN_ORIGIN! },
    })
    assert.equal(response.status, 401)
    assert.deepEqual(await response.json(), { code: 'unauthorized' })
  }
  const session = () => app.request('/v1/player/session', { headers: { cookie } })
  assert.deepEqual((await (await session()).json()).player, profile)
  localSql("update public.players set disabled=true where id=:'id'", { id: profile.id })
  assert.equal((await session()).status, 401)
  assert.partialDeepStrictEqual(await (await signIn()).json(), { code: 'disabled', retryable: false })
})

test('signing out revokes the player cookie even if replayed', async () => {
  const { app, send, verify, email } = login()
  localSql("insert into public.player_admissions(email) values (:'email')", { email })
  await send()
  const response = await verify(await playerCode(email))
  const cookie = response.headers.get('set-cookie')!.split(';')[0]!
  const path = '/v1/player/session'
  assert.equal((await app.request(path, { headers: { cookie }, method: 'DELETE' })).status, 204)
  assert.equal((await app.request(path, { headers: { cookie } })).status, 401)
})

test('player challenges reject a different purpose or challenge and report retryability', async () => {
  const { app, send, email } = login()
  const challenge = await send()
  assert.equal(challenge.status, 200)
  const { challengeId } = await challenge.json()
  const code = await playerCode(email)
  const attempt = (extra: object) =>
    app.request('/v1/player/auth/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, code, challengeId, agreed: true, ...extra }),
    })
  assert.equal((await attempt({ purpose: 'delete' })).status, 400)
  assert.equal((await attempt({ agreed: false })).status, 400)
  const other = randomUUID()
  assert.deepEqual(await (await attempt({ challengeId: other })).json(), {
    challengeId: other,
    code: 'expired_code',
    retryable: false,
  })
  assert.deepEqual(await (await attempt({})).json(), {
    challengeId,
    code: 'not_admitted',
    retryable: false,
  })
})

test('delivery time counts toward the resend and expiry limits', async () => {
  const started = Date.now()
  let elapsed = 0
  const app = createApp(undefined, () => {
    const current = started + elapsed
    elapsed = 20000
    return current
  })
  const request = await app.request('/v1/player/auth/challenges', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: randomUUID() + '@example.test', language: 'en', agreed: true }),
  })
  const { resendAfter, expiresIn } = await request.json()
  assert.equal(resendAfter, 40)
  assert.equal(expiresIn, 580)
})

test('two logins share one profile, but a late sign-out cannot revoke the new login', async () => {
  const { app, send, advance, verify, email } = login()
  localSql("insert into public.player_admissions(email) values (:'email')", { email })
  async function device(zone: string) {
    assert.equal((await send()).status, 200)
    const response = await verify(await playerCode(email), zone)
    assert.equal(response.status, 200)
    const cookie = response.headers.get('set-cookie')!.split(';')[0]!
    const session = await response.json()
    const request = (tag?: string) =>
      app.request('/v1/player/session', {
        method: tag ? 'DELETE' : 'GET',
        headers: tag ? { cookie, 'x-player-session': tag } : { cookie },
      })
    return { session, request }
  }
  const first = await device('Asia/Tokyo')
  advance(60000)
  const second = await device('America/Los_Angeles')
  assert.deepEqual(first.session.player, second.session.player)
  assert.equal(second.session.player.timeZone, 'Asia/Tokyo')
  assert.notEqual(first.session.sessionTag, second.session.sessionTag)
  assert.equal((await second.request(first.session.sessionTag)).status, 403)
  const ended = await first.request(first.session.sessionTag)
  assert.equal(ended.status, 204)
  assert.equal(ended.headers.get('set-cookie'), null)
  assert.equal((await first.request()).status, 401)
  const restored = await second.request()
  assert.match(restored.headers.get('cache-control')!, /no-store/)
  assert.partialDeepStrictEqual(await restored.json(), {
    player: first.session.player,
    sessionTag: second.session.sessionTag,
    absoluteExpiresAt: second.session.absoluteExpiresAt,
  })
})

test('player inactivity slides at 30 days and never extends the 180-day limit', () => {
  // now() is constant inside a transaction, including read_player_session.
  const id = randomUUID()
  const result = localSql(
    `
    begin;
    insert into auth.users(id,email) values (:'id',:'email');
    insert into public.player_admissions values (:'email');
    insert into public.players(id,identity_id,nickname,time_zone) values (:'id',:'id','Scout','UTC');
    insert into public.player_sessions(token_hash,player_id,started_at,active_at)
      values (:'id',:'id',now()-interval '60 days',now()-interval '30 days'+interval '1 ms');
    select (read_player_session(:'id')->>'expiresAt')::timestamptz = now()+interval '30 days';
    update player_sessions set active_at=now()-interval '30 days' where player_id=:'id';
    select read_player_session(:'id') is null;
    update player_sessions set active_at=now(),started_at=now()-interval '180 days'+interval '1 ms'
      where player_id=:'id';
    select (read_player_session(:'id')->>'expiresAt')::timestamptz = now()+interval '1 ms';
    update player_sessions set started_at=now()-interval '180 days' where player_id=:'id';
    select read_player_session(:'id') is null;
    rollback;
  `,
    { id, email: id + '@example.test' },
  )
  assert.equal(result, 't\nt\nt\nt')
})

test('player sign-in, admin sign-in and deletion codes stay separate for the same mailbox', async () => {
  const { app, send, verify, email, advance } = login()
  localSql(
    "insert into public.player_admissions values(:'email');insert into public.admin_grants(email) values(:'email')",
    { email },
  )
  assert.equal((await send()).status, 200)
  const session = await verify(await playerCode(email))
  const { player } = await session.json()
  const cookie = session.headers.get('set-cookie')!.split(';')[0]!
  const post = (path: string, body: object) =>
    app.request('/v1/player/account/' + path, {
      method: 'POST',
      headers: { cookie, 'x-player-id': player.id, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })
  const origin = process.env.ADMIN_ORIGIN!
  const admin = (step: string, body: object) =>
    app.request('/v1/admin/auth/' + step, {
      method: 'POST',
      headers: { origin, 'content-type': 'application/json' },
      body: JSON.stringify({ email, ...body }),
    })
  advance(60000)
  assert.equal((await send()).status, 200)
  const playerOtp = await playerCode(email)
  const grant = await (await admin('challenges', { language: 'en' })).json()
  const adminOtp = await adminCode(email)
  const { challengeId } = await (await post('deletion-challenges', { language: 'en' })).json()
  const otp = await deletionCode(email)
  assert.equal((await verify(otp)).status, 422)
  const adminLogin = (code: string) => admin('sessions', { challengeId: grant.challengeId, code })
  assert.equal((await adminLogin(otp)).status, 422)
  const prove = (code: string) => post('deletion-verifications', { code, challengeId })
  for (const other of [playerOtp, adminOtp]) assert.equal((await prove(other)).status, 422)
  const { confirmation } = await (await prove(otp)).json()
  assert.equal((await prove(otp)).status, 422)
  const adminSession = await adminLogin(adminOtp)
  const adminCookie = adminSession.headers.get('set-cookie')!.split(';')[0]!
  assert.equal((await post('deletions', { confirmation, decision: 'delete' })).status, 204)
  assert.equal((await verify(playerOtp)).status, 403)
  assert.equal(
    (await app.request('/v1/admin/session', { headers: { origin, cookie: adminCookie } })).status,
    200,
  )
})

test('disabling a player revokes every device but keeps the admin, invoices and original collection deadlines', async () => {
  const { app, email, send, verify, advance } = login()
  localSql(
    "insert into public.player_admissions values(:'email');insert into public.admin_grants(email) values(:'email')",
    { email },
  )
  async function signIn() {
    assert.equal((await send()).status, 200)
    const reply = await verify(await playerCode(email))
    advance(60000)
    return reply
  }
  const original = await signIn()
  const {
    player: { id },
  } = await original.json()
  const cookie = (response: Response) => response.headers.get('set-cookie')!.split(';')[0]!
  const origin = process.env.ADMIN_ORIGIN!
  const post = (step: string, body: object, token = '') =>
    app.request('/v1/admin/' + step, {
      method: 'POST',
      headers: { origin, cookie: token, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
  const { challengeId } = await (await post('auth/challenges', { email, language: 'en' })).json()
  const operator = cookie(
    await post('auth/sessions', { email, challengeId, code: await adminCode(email) }),
  )
  const path = 'players/' + id
  const detail = async () => {
    const result = await app.request('/v1/admin/' + path, { headers: { origin, cookie: operator } })
    assert.equal(result.status, 200)
    return result.json()
  }
  const first = player(id)
  const second = player(id)
  const saved = await readyCard(first)
  assert.equal((await saved.save()).status, 200)
  const pending = await readyCard(first)
  const photo = (await sample()).photo
  const scan = await second.request('observations', await second.put(photo))
  assert.ok(scan.ok)
  const { id: task } = await scan.json()
  const upload = await second.put(photo)
  const images = [saved.path + '/original', saved.path + '/illustration']
  for (const image of images) assert.equal((await second.request(image)).status, 200)
  const { accessVersion, balance } = await detail()
  const change = (action: string, version: string, token = operator) =>
    post(path + '/' + action, { accessVersion: version, operator: email }, token)
  assert.equal((await change('disable', accessVersion, cookie(original))).status, 401)
  const grant = {
    requestId: randomUUID(),
    operator: email,
    quantity: 2,
    before: balance.remaining,
    resetAt: balance.resetAt,
    reason: 'Interrupted scan',
  }
  const results = await Promise.all([
    change('disable', accessVersion),
    change('disable', accessVersion),
    post(path + '/grants', grant, operator),
  ])
  assert.equal(results[2]?.status, 200)
  const actions = results.slice(0, 2)
  assert.deepEqual(actions.map((x) => x.status).sort(), [200, 409])
  const disabled = await actions.find((x) => x.ok)!.json()
  assert.equal(disabled.disabled, true)
  const account = await detail()
  assert.equal(account.disabled, true)
  assert.equal(account.grants, 2)
  for (const device of [first, second]) {
    for (const resource of ['dex', ...images]) assert.equal((await device.request(resource)).status, 401)
    assert.equal((await device.request('observations', upload)).status, 401)
  }
  const denied = await signIn()
  assert.equal(denied.headers.get('set-cookie'), null)
  assert.equal((await denied.json()).code, 'disabled')
  const models = controlledScans(privatePhotos)
  await identifyScan(task, models.identifyFixture)
  await illustrateScan(task, models.illustrateFixture)
  for (const phase of ['identification', 'illustration'])
    await reconcileFee(admin, task, task + '/' + phase, models.controlledReceipts)
  assert.equal(
    localSql(
      "select micros,original_micros,reconciled_at is not null from public.scan_reservations where observation_id=:'task'",
      { task },
    ),
    '51000|60000|t',
  )
  assert.equal(
    localSql(
      `select count(*) from public.player_cards where
    (observation_id=:'task' or (id=:'pending' and date_trunc('milliseconds',expires_at)=date_trunc('milliseconds',:'deadline'::timestamptz)))
    and expires_at=created_at+interval '30 minutes'`,
      { task, pending: pending.id, deadline: pending.expiresAt },
    ),
    '2',
  )
  localSql(
    `update public.player_cards set created_at=now()-interval '30 minutes',expires_at=now()
    where observation_id=:'task' or id=:'pending'`,
    { task, pending: pending.id },
  )
  await offlineTick()
  assert.equal(
    localSql(
      `select count(*) from public.card_collections cc join public.player_cards c on c.id=cc.card_id
    where cc.player_id=:'id' and method='automatic' and collected_at=c.expires_at`,
      { id },
    ),
    '2',
  )
  assert.equal((await change('restore', accessVersion)).status, 409)
  const deleted = player()
  localSql("update public.players set deleted_at=now() where id=:'id'", { id: deleted.id })
  assert.equal(
    (await post('players/' + deleted.id + '/restore', { accessVersion, operator: email }, operator))
      .status,
    404,
  )
  const restored = await change('restore', account.accessVersion)
  assert.equal((await restored.json()).disabled, false)
  assert.equal((await change('disable', accessVersion)).status, 409)
  for (const device of [first, second]) assert.equal((await device.request(images[0]!)).status, 401)
  const fresh = await signIn()
  assert.equal((await fresh.json()).player.id, id)
  const read = (session: Response, url: string) =>
    app.request('/v1/player/' + url, { headers: { cookie: cookie(session), 'x-player-id': id } })
  assert.equal((await read(original, 'dex')).status, 401)
  for (const resource of ['dex', ...images]) assert.equal((await read(fresh, resource)).status, 200)
  const updated = await detail()
  assert.equal(updated.cards, 3)
  assert.equal(updated.xp, account.xp)
  for (const card of updated.items)
    assert.equal((await read(fresh, 'cards/' + card.cardId + '/illustration')).status, 200)
  for (const action of ['disable', 'restore']) {
    const events = await activity(operator, { object: id, action })
    assert.deepEqual(new Set(events.items.map((row) => row.success)), new Set([true, false]))
  }
  localSql("delete from public.admin_grants where email=:'email'", { email })
  assert.equal((await change('disable', accessVersion)).status, 401)
  assert.equal((await read(fresh, 'dex')).status, 200)
  assert.equal(
    localSql(
      `select action,result,administrator is not null from public.player_access_events
    where player_id=:'id' order by occurred_at`,
      { id },
    ),
    'disable|unauthorized|f\ndisable|applied|t\ndisable|conflict|t\nrestore|conflict|t\nrestore|applied|t\ndisable|conflict|t\ndisable|unauthorized|f',
  )
  assert.equal(
    localSql(
      `begin;
    update public.players set deleted_at=now() where id=:'id';
    select player_id is null from public.player_access_events where id=:'audit';
    rollback;`,
      { id, audit: disabled.auditId },
    ),
    't',
  )
})
