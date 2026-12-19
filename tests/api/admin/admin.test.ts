import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { test } from 'node:test'
import { createApp } from '../../../apps/api/src/app.js'
import { localSql } from '../../fixtures/services.js'
import { adminCode } from '../../helpers/mail.js'

function setup() {
  const email = randomUUID() + '@example.test'
  let now = Date.now()
  const app = createApp(undefined, () => now)
  const origin = process.env.ADMIN_ORIGIN!
  let challengeId: string
  const post = (action: string, body: object) =>
    app.request('/v1/admin/auth/' + action, {
      method: 'POST',
      headers: { origin, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
  const send = async (language = 'en') => {
    const response = await post('challenges', { email, language })
    if (response.ok) challengeId = (await response.clone().json()).challengeId
    return response
  }
  const verify = (code: string, id = challengeId) => post('sessions', { email, challengeId: id, code })
  const login = async () => {
    assert.equal((await send()).status, 200)
    const response = await verify(await adminCode(email))
    assert.equal(response.status, 200)
    assert.equal((await response.json()).email, email)
    const cookie = response.headers.get('set-cookie')!
    assert.match(cookie, /^admin=.*Path=\/v1\/admin.*HttpOnly.*SameSite=Strict/)
    return cookie.split(';')[0]!
  }
  return {
    email,
    send,
    verify,
    login,
    advance: (ms: number) => {
      now += ms
    },
    grant: () => localSql("insert into public.admin_grants(email) values (:'email')", { email }),
    revoke: () => localSql("delete from public.admin_grants where email=:'email'", { email }),
    session: (cookie: string, method = 'GET', source = origin) =>
      app.request('/v1/admin/session', { method, headers: { cookie, origin: source } }),
    age: (assignment: string) =>
      localSql(
        'update public.admin_sessions set ' +
          assignment +
          " where grant_id=(select id from public.admin_grants where email=:'email')",
        { email },
      ),
  }
}

test('no admin registration, no Auth identity on denial, no H5 access', async () => {
  const a = setup()
  assert.equal((await a.send()).status, 403)
  assert.equal(localSql("select count(*) from auth.users where email=:'email'", { email: a.email }), '0')
  assert.equal((await a.session('player=invalid')).status, 401)
  const response = await a.session('', 'GET', process.env.H5_ORIGIN)
  assert.equal(response.status, 403)
  assert.equal(response.headers.get('Access-Control-Allow-Origin'), null)
  assert.equal(
    localSql(
      "select has_table_privilege('authenticated','public.admin_grants','select'), has_function_privilege('anon','public.login_admin(uuid,uuid,text,text)','execute')",
    ),
    'f|f',
  )
})

test('only the latest challenge works, with 60s resend, 5 guesses and 10min expiry', async () => {
  const a = setup()
  a.grant()
  const sends = await Promise.all([a.send(), a.send()])
  assert.deepEqual(sends.map((r) => r.status).sort(), [200, 429])
  const old = await sends.find((r) => r.ok)!.json()
  a.advance(59999)
  assert.equal((await a.send()).status, 429)
  a.advance(1)
  assert.equal((await a.send('zh')).status, 200)
  const code = await adminCode(a.email, 'zh')
  assert.deepEqual(await (await a.verify(code, old.challengeId)).json(), { code: 'expired_code' })
  for (let i = 1; i <= 5; i++)
    assert.deepEqual(await (await a.verify(code === '000000' ? '111111' : '000000')).json(), {
      code: i < 5 ? 'wrong_code' : 'expired_code',
    })
  assert.equal((await a.verify(code)).status, 422)
  a.advance(60000)
  assert.equal((await a.send()).status, 200)
  a.advance(600000)
  assert.deepEqual(await (await a.verify(await adminCode(a.email))).json(), { code: 'expired_code' })
})

test('revocation removes all sessions and pending codes even after reauthorization', async () => {
  const a = setup()
  a.grant()
  const first = await a.login()
  assert.equal((await a.verify(await adminCode(a.email))).status, 422)
  a.advance(60000)
  const second = await a.login()
  a.advance(60000)
  await a.send()
  const code = await adminCode(a.email)
  a.revoke()
  a.grant()
  for (const cookie of [first, second]) {
    assert.equal((await a.session(cookie)).status, 401)
    assert.equal((await a.session(cookie, 'POST')).status, 401)
  }
  assert.equal((await a.verify(code)).status, 422)
})

test('passive checks do not extend 30min idle, activity never extends 12h, logout rejects replay', async () => {
  const a = setup()
  a.grant()
  const cookie = await a.login()
  const app = createApp()
  for (const credential of [cookie, cookie.replace('admin=', 'player=')]) {
    const response = await app.request('/v1/player/session', { headers: { cookie: credential } })
    assert.equal(response.status, 401)
    assert.deepEqual(await response.json(), { code: 'unauthorized', retryable: false })
  }
  a.age("active_at=now()-interval '29 minutes', started_at=now()-interval '1 hour'")
  const before = await a.session(cookie)
  assert.equal(before.headers.get('cache-control'), 'private, no-store')
  const old = await before.json()
  assert.deepEqual(await (await a.session(cookie)).json(), old)
  const updated = await (await a.session(cookie, 'POST')).json()
  assert.ok(Date.parse(updated.expiresAt) > Date.parse(old.expiresAt))
  assert.equal(updated.absoluteExpiresAt, old.absoluteExpiresAt)
  a.age("active_at=now()-interval '30 minutes'")
  assert.equal((await a.session(cookie, 'POST')).status, 401)
  a.age("active_at=now(), started_at=now()-interval '11 hours 59 minutes'")
  const capped = await (await a.session(cookie, 'POST')).json()
  assert.ok(capped.expiresAt && capped.expiresAt === capped.absoluteExpiresAt)
  a.age("started_at=now()-interval '12 hours'")
  assert.equal((await a.session(cookie)).status, 401)
  a.advance(60000)
  const next = await a.login()
  assert.equal((await a.session(next, 'DELETE')).status, 204)
  assert.equal((await a.session(next)).status, 401)
})
