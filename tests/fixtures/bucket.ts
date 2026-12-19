import { createHash } from 'node:crypto'
import { admin, bucket, catalogBucket, seedStorage, storage } from './services.js'
import { readFileSync } from 'node:fs'

for (const url of [bucket, catalogBucket]) {
  const created = await seedStorage.fetch(url!, { method: 'PUT' })
  if (!created.ok && created.status !== 409) throw new Error('Local bucket unavailable')
}
const body = `<CORSConfiguration xmlns="http://s3.amazonaws.com/doc/2006-03-01/">
<CORSRule><AllowedOrigin>http://127.0.0.1:3000</AllowedOrigin><AllowedMethod>PUT</AllowedMethod>
<AllowedHeader>Content-Type</AllowedHeader></CORSRule></CORSConfiguration>`
const cors = await seedStorage.fetch(bucket + '?cors', {
  method: 'PUT',
  body,
  headers: {
    'Content-Type': 'application/xml',
    'Content-MD5': createHash('md5').update(body).digest('base64'),
  },
})
if (!cors.ok) throw new Error('Local CORS setup failed: ' + cors.status)

async function configureUser(
  name: 'observations' | 'catalog',
  user: string,
  secretKey: string,
  write = false,
) {
  const policy = 'local-' + name + (write ? '-writer' : '')
  const action = write
    ? ['s3:PutObject']
    : name === 'catalog'
      ? ['s3:GetObject']
      : ['s3:GetObject', 's3:PutObject', 's3:DeleteObject']
  async function configure(path: string, body: object, method = 'PUT') {
    const url = new URL('/rustfs/admin/v3/' + path, bucket)
    const result = await seedStorage.fetch(url.href, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    if (!result.ok) throw new Error(`RustFS ${path} failed (${result.status})`)
  }
  await configure('add-user?accessKey=' + user, { secretKey, status: 'enabled' })
  await configure('add-canned-policy?name=' + policy, {
    Version: '2012-10-17',
    Statement: [{ Effect: 'Allow', Action: action, Resource: [`arn:aws:s3:::${name}/*`] }],
  })
  await configure('idp/builtin/policy/attach', { user, policies: [policy] }, 'POST')
}

await configureUser('observations', process.env.R2_ACCESS_KEY_ID!, process.env.R2_SECRET_ACCESS_KEY!)
await configureUser(
  'catalog',
  process.env.CATALOG_R2_ACCESS_KEY_ID!,
  process.env.CATALOG_R2_SECRET_ACCESS_KEY!,
)

await configureUser(
  'catalog',
  process.env.CATALOG_R2_WRITE_KEY_ID!,
  process.env.CATALOG_R2_WRITE_SECRET!,
  true,
)
const cat = JSON.parse(readFileSync('tests/fixtures/cat.json', 'utf8'))
await admin.from('species').upsert(cat).throwOnError()
const sample = await storage.fetch(bucket + '/fixtures/01D.png', {
  method: 'PUT',
  body: new Uint8Array(readFileSync('tests/fixtures/01D.png')),
  headers: { 'Content-Type': 'image/png' },
})
if (!sample.ok) throw new Error('Sample unavailable')

// Synthetic budget for the disposable stack only. Production starts paused.
await admin
  .from('scan_policy')
  .update({ enabled: true, daily_limit_micros: 100000000, reserve_micros: 60000 })
  .eq('singleton', true)
  .throwOnError()

// Published identity fixture for players, separate from the legacy guest catalog.
await admin
  .from('published_scan_species')
  .upsert({
    species_id: 'f883c440-473b-4983-80a0-c04a13095108',
    category_id: 'mammals',
    release_id: '91336dbe-7ff5-48d1-b08a-70f95f300c1d',
    source_ids: ['fixture:cat'],
    scientific_name: 'Felis catus',
    synonyms: ['Felis silvestris catus'],
    zh: '家猫',
    en: 'Domestic cat',
    collecting: true,
    rarity: 'common',
    card_profile: {
      introduction: {
        zh: '家猫听觉灵敏，平衡感出色，是敏捷的猎手。',
        en: 'Domestic cats are agile hunters with sharp hearing and excellent balance.',
      },
      fact: { zh: '胡须能帮助猫感知附近的障碍物。', en: 'Whiskers help cats sense nearby obstacles.' },
      stats: [58, 62, 44, 86, 65, 70],
    },
  })
  .throwOnError()
