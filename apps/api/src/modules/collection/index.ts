import { z } from 'zod'
import type { DatabaseClient } from '../../infrastructure/database.js'

export async function collectDue(db: DatabaseClient, owner: string) {
  const { data } = await db.rpc('collect_due', { owner_id: owner }).throwOnError()
  return z.object({ nextDeadline: z.string().nullable() }).parse(data).nextDeadline
}
