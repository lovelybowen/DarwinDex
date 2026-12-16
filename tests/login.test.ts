import { localSql } from './fixtures.js'
import { playerCode } from './mail.js'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { test } from 'node:test'
import { createApp } from '../apps/api/src/app.js'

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
    verify: (code: string, timeZone?: string) =>
      post('sessions', { email, challengeId, agreed: true, code, timeZone }),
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
    assert.deepEqual(await (await verify(first)).json(), {
      code: i === 5 ? 'expired_code' : 'wrong_code',
    })
  assert.deepEqual(await (await verify(current)).json(), { code: 'expired_code' })
  advance(60000)
  assert.equal((await send()).status, 200)
  advance(600000)
  assert.deepEqual(await (await verify(await playerCode(email))).json(), { code: 'expired_code' })
})

test('a verified player gets one profile and keeps the registration time zone when registration closes', async () => {
  const { email, send, advance, verify } = login()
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
  assert.equal((await send({ email: email.toUpperCase() })).status, 200)
  localSql('update public.player_registration set enabled=false')
  try {
    assert.deepEqual(
      (await (await verify(await playerCode(email), 'Europe/Paris')).json()).player,
      profile,
    )
  } finally {
    localSql('update public.player_registration set enabled=true')
  }
})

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
  assert.deepEqual(await denied.json(), { code: 'not_admitted' })
  localSql("insert into public.player_admissions(email) values (:'email')", { email })
  assert.equal((await send()).status, 200)
  localSql('update public.player_registration set enabled=false')
  try {
    assert.deepEqual(await (await verify(await playerCode(email))).json(), {
      code: 'registration_closed',
    })
  } finally {
    localSql('update public.player_registration set enabled=true')
  }
  advance(60000)
  const ok = await signIn()
  const { player: profile } = await ok.json()
  assert.equal(profile.timeZone, 'UTC')
  const cookie = ok.headers.get('set-cookie')!.split(';')[0]!
  const session = () => app.request('/v1/player/session', { headers: { cookie } })
  assert.deepEqual((await (await session()).json()).player, profile)
  localSql("update public.players set disabled=true where id=:'id'", { id: profile.id })
  assert.equal((await session()).status, 401)
  assert.deepEqual(await (await signIn()).json(), { code: 'disabled' })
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
