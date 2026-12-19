import { createHmac, randomInt } from 'node:crypto'
import { setTimeout } from 'node:timers/promises'
import { database, type DatabaseClient } from '../../infrastructure/database.js'

export function loginCode(purpose: 'player' | 'admin' | 'deletion') {
  const offset = { player: 0, admin: 333333, deletion: 666666 }[purpose]
  const value = offset + randomInt(333333)
  return String(value).padStart(6, '0')
}

export async function verifyLoginIdentity(db: DatabaseClient, email: string, challenge: string) {
  const mailbox = createHmac('sha256', process.env.SUPABASE_SERVICE_ROLE_KEY!)
    .update('email-verification:' + email)
    .digest('hex')
  // Supabase Auth replaces the previous magic link for a confirmed email.
  const deadline = Date.now() + 32000
  while (
    !(await db.rpc('claim_email_verification', { address_key: mailbox, challenge }).throwOnError()).data
  ) {
    if (Date.now() >= deadline) throw new Error('Email verification busy')
    await setTimeout(100)
  }
  try {
    const { data: link, error: issueError } = await db.auth.admin.generateLink({
      type: 'magiclink',
      email,
    })
    if (issueError) throw issueError
    const auth = database().auth
    const { data, error } = await auth.verifyOtp({
      token_hash: link.properties.hashed_token,
      type: 'email',
    })
    if (error || !data.session || data.user?.email !== email)
      throw new Error('Email verification unavailable')
    await auth.signOut({ scope: 'local' })
    return data.user.id
  } finally {
    await db
      .from('email_verification_locks')
      .delete()
      .eq('mailbox', mailbox)
      .eq('owner', challenge)
      .throwOnError()
  }
}
