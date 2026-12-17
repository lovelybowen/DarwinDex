import { createClient } from '@supabase/supabase-js'
import { pathToFileURL } from 'node:url'

const ref = process.env.SUPABASE_PROJECT_REF
if (!/^[a-z0-9]{20}$/.test(ref || '') || process.env.DEPLOY_ENV !== 'develop') {
  throw new Error('A dedicated develop project is required')
}
export const origin = 'https://' + ref + '.supabase.co'
export const admin = createClient(origin, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
})

export async function grant(id) {
  if (!/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id)) throw new Error('Invalid test ID')
  const { data, error } = await admin.auth.admin.getUserById(id)
  if (error || !data.user?.is_anonymous || data.user.id !== id) {
    throw new Error('Unknown anonymous test identity')
  }
  await admin.from('eligible_guests').upsert({ owner_id: id }, { ignoreDuplicates: true }).throwOnError()
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  // Require the operator to explicitly identify the test project and the exact guest.
  if (process.argv[2] !== ref || process.argv.length !== 4)
    throw new Error('Expected project ref and test ID')
  await grant(process.argv[3])
  console.log('Test access granted on develop')
}
