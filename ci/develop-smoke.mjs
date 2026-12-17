import assert from 'node:assert/strict'
import { chromium } from '@playwright/test'
import { AwsClient } from 'aws4fetch'
import sharp from 'sharp'
import { admin, grant, origin } from './develop-guest.mjs'

const h5 = 'https://' + process.env.H5_HOST
const api = 'https://' + process.env.API_HOST
const bucket = process.env.R2_BUCKET_URL
assert.match(
  bucket,
  /^https:\/\/[a-f0-9]{32}(?:\.(?:eu|fedramp))?\.r2\.cloudflarestorage\.com\/[a-z0-9-]+$/,
)
const storage = new AwsClient({
  service: 's3',
  region: 'auto',
  accessKeyId: process.env.R2_ACCESS_KEY_ID,
  secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
})
const photo = await sharp({ create: { width: 64, height: 48, channels: 3, background: 'orange' } })
  .jpeg()
  .toBuffer()
const browser = await chromium.launch()
const guests = []
let upload

async function attempt() {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
  await page.goto(h5 + '/guest')
  await page.locator('input[type=file]').setInputFiles({
    name: 'sample.jpg',
    mimeType: 'image/jpeg',
    buffer: photo,
  })
  const button = page.getByRole('button', { name: '确认提交' })
  const [registration, denied] = await Promise.all([
    page.waitForResponse(
      (r) => r.url() === origin + '/auth/v1/signup' && r.request().method() === 'POST',
    ),
    page.waitForResponse((r) => r.url() === api + '/v1/uploads' && r.request().method() === 'POST'),
    button.click(),
  ])
  const session = await registration.json()
  assert.ok(registration.ok() && session.user?.is_anonymous && session.access_token)
  const { data } = await admin.auth.getUser(session.access_token)
  assert.ok(data.user?.id === session.user.id && data.user.is_anonymous)
  guests.push(session.user.id)
  assert.equal(denied.status(), 403)
  await page.getByText('需要邀请资格才能提交。').waitFor()
  await page.getByText('测试环境 · 固定返回家猫样卡').waitFor()
  assert.ok((await page.locator('code').textContent()) === session.user.id, 'Wrong test ID')
  return { page, button, id: session.user.id, token: session.access_token }
}

async function run() {
  const owner = await attempt()
  await grant(owner.id)
  console.log('Ineligible guest blocked. Temporary test access granted.')
  const [ticket] = await Promise.all([
    owner.page.waitForResponse(
      (r) => r.url() === api + '/v1/uploads' && r.request().method() === 'POST',
    ),
    owner.button.click(),
  ])
  assert.equal(ticket.status(), 200)
  upload = ticket.request().postDataJSON()
  await owner.page.getByText('Felis catus').first().waitFor({ timeout: 60000 })
  await owner.page.getByRole('img', { name: '家猫个体插画' }).waitFor({ timeout: 60000 })
  await owner.page.reload()
  await owner.page.getByRole('button', { name: '私有日志' }).click()
  await owner.page.getByRole('listitem').waitFor()
  const { data: list } = await admin
    .from('observations')
    .select('id')
    .eq('owner_id', owner.id)
    .throwOnError()
  assert.equal(list.length, 1)
  const { data: card } = await admin
    .from('cards')
    .select('id,output_version')
    .eq('observation_id', list[0].id)
    .single()
    .throwOnError()
  assert.ok(card.output_version.startsWith('controlled-'))
  const other = await attempt()
  assert.ok(other.id !== owner.id)
  for (const path of ['/v1/discoveries/' + list[0].id, '/v1/cards/' + card.id + '/illustration']) {
    const response = await fetch(api + path, { headers: { Authorization: 'Bearer ' + other.token } })
    assert.equal(response.status, 404)
  }
  console.log('Controlled cat, refresh and cross-guest isolation passed.')
}

async function cleanup() {
  for (const id of guests) {
    await admin.from('eligible_guests').delete().eq('owner_id', id).throwOnError()
    const { data } = await admin
      .from('observations')
      .select('id,submission_id,upload_sha256')
      .eq('owner_id', id)
      .throwOnError()
    // Remove only objects under this run's fresh identities, never caller-provided URLs.
    const keys = new Set()
    if (id === guests[0] && upload)
      keys.add('incoming/' + id + '/' + upload.submissionId + '/' + upload.sha256)
    for (const item of data) {
      const tail = id + '/' + item.submission_id + '/' + item.upload_sha256
      keys.add('incoming/' + tail)
      keys.add('photos/' + tail)
      keys.add('illustrations/' + item.id + '/illustration.png')
      for (const table of ['cards', 'pending_tasks']) {
        await admin.from(table).delete().eq('observation_id', item.id).throwOnError()
      }
      await admin.from('observations').delete().eq('id', item.id).eq('owner_id', id).throwOnError()
    }
    for (const key of keys) {
      assert.match(
        key,
        /^(?:(?:incoming|photos)\/[a-f0-9-]{36}\/[a-f0-9-]{36}\/[a-f0-9]{64}|illustrations\/[a-f0-9-]{36}\/illustration\.png)$/,
      )
      const result = await storage.fetch(bucket + '/' + key, { method: 'DELETE' })
      assert.ok(result.ok || result.status === 404)
    }
    const { error } = await admin.auth.admin.deleteUser(id)
    if (error) throw new Error('Unable to remove temporary test identity')
  }
  console.log('Temporary test data removed.')
}

try {
  await run()
} finally {
  await browser.close()
  await cleanup()
}
