import { deletionCode } from '../helpers/mail.js'
import { illustrateScan, identifyScan } from '../../apps/api/src/modules/scans/index.js'
import { controlledIllustration } from '@darwindex/ai/controlled-illustration'
import { privatePhotos } from '../../apps/api/src/infrastructure/photos.js'
import { controlledIdentification } from '@darwindex/ai/controlled-identification'
import assert from 'node:assert/strict'
import { randomUUID, createHmac } from 'node:crypto'
import { createApp } from '../../apps/api/src/app.js'
import { ScanReceipt } from '../../packages/contracts/scans.js'
import { localSql, reference, sample } from './services.js'

export const app = createApp()

export function player(existingId?: string, api = app) {
  const token = randomUUID()
  const id = existingId ?? randomUUID()
  const instanceId = randomUUID()
  const email = id + '@example.test'
  const hash = createHmac('sha256', process.env.SUPABASE_SERVICE_ROLE_KEY!)
    .update('player-login:' + token)
    .digest('hex')
  const createPlayer = existingId
    ? ''
    : `insert into auth.users(id,email,email_confirmed_at) values (:'id',:'email',now());
       insert into public.player_admissions values (:'email');
       insert into public.players(id,identity_id,nickname,time_zone) values (:'id',:'id','Scout','Asia/Tokyo');`
  localSql(
    `${createPlayer}
     insert into public.player_sessions(token_hash,player_id) values (:'hash',:'id')`,
    { id, email, hash },
  )
  const request = (path: string, body?: object, expectedPlayer = id, method?: 'DELETE') =>
    api.request('/v1/player/' + path, {
      method: method ?? (body ? (path === 'profile' ? 'PATCH' : 'POST') : 'GET'),
      headers: {
        cookie: 'player=' + token,
        'content-type': 'application/json',
        'x-player-id': expectedPlayer,
      },
      body: JSON.stringify(body),
    })
  async function put(photo: Buffer, upload = reference(photo)) {
    const ticket = await request('uploads', upload)
    assert.equal(ticket.status, 200)
    const { putUrl } = await ticket.json()
    assert.equal(new URL(putUrl).searchParams.get('X-Amz-Expires'), '300')
    const sent = await fetch(putUrl, {
      method: 'PUT',
      body: new Uint8Array(photo),
      headers: { 'content-type': 'image/jpeg' },
    })
    assert.ok(sent.ok)
    return { ...upload, instanceId }
  }
  return {
    id,
    instanceId,
    request,
    put,
    scanner: async () => (await request('scanner?instanceId=' + instanceId)).json(),
  }
}

export async function acceptedScan(p = player()) {
  const body = await p.put((await sample()).photo)
  const response = await p.request('observations', body)
  const receipt = await response.json()
  assert.equal(response.status, 200, `Scan intake returned HTTP ${response.status} (${receipt?.code})`)
  const { id } = ScanReceipt.parse(receipt)
  const path = 'observations/' + id + '?instanceId='
  const check = () => p.request(path + p.instanceId)
  return { p, id, path, check }
}

export async function readyCard(p = player()) {
  const { id: observation } = await acceptedScan(p)
  await identifyScan(observation, controlledIdentification)
  await illustrateScan(observation, controlledIllustration(privatePhotos().read))
  const { id, expiresAt } = await (
    await p.request('observations/' + observation + '/card?instanceId=' + p.instanceId)
  ).json()
  assert.ok(id)
  const key = { requestId: randomUUID(), instanceId: p.instanceId }
  const path = 'cards/' + id
  const save = (requestId: string = key.requestId) => p.request(path + '/save', { ...key, requestId })
  const decision = () => p.request(path + '?' + new URLSearchParams(key))
  const discard = (requestId: string = key.requestId) =>
    p.request(path + '/discard', { ...key, requestId, confirmed: true })
  return { id, observation, expiresAt, key, save, decision, discard, p, path }
}

export async function deletionReview(p: ReturnType<typeof player>) {
  const challenge = await p.request('account/deletion-challenges', { language: 'en' })
  assert.equal(challenge.status, 200)
  const { challengeId } = await challenge.json()
  const code = await deletionCode(p.id + '@example.test')
  const verified = await p.request('account/deletion-verifications', { challengeId, code })
  assert.equal(verified.status, 200)
  const review = await verified.json()
  assert.partialDeepStrictEqual(review, {
    cleanupHours: 24,
    backupDays: 7,
    revoke: 'all_player_sessions',
    remove: 'account_and_private_assets',
  })
  return { confirmation: review.confirmation as string, decision: 'delete' }
}
