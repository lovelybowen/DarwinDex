import { createHash } from 'node:crypto'
import { admin, bucket, storage } from './fixtures.js'
import { readFileSync } from 'node:fs'

const created = await storage.fetch(bucket!, { method: 'PUT' })
if (!created.ok && created.status !== 409) throw new Error('Local bucket unavailable')
const body = `<CORSConfiguration xmlns="http://s3.amazonaws.com/doc/2006-03-01/">
<CORSRule><AllowedOrigin>http://127.0.0.1:3000</AllowedOrigin><AllowedMethod>PUT</AllowedMethod>
<AllowedHeader>Content-Type</AllowedHeader></CORSRule></CORSConfiguration>`
const cors = await storage.fetch(bucket + '?cors', {
  method: 'PUT',
  body,
  headers: {
    'Content-Type': 'application/xml',
    'Content-MD5': createHash('md5').update(body).digest('base64'),
  },
})
if (!cors.ok) throw new Error('Local CORS setup failed: ' + cors.status)

const cat = JSON.parse(readFileSync('tests/cat.json', 'utf8'))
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
