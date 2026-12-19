import { createClient } from '@supabase/supabase-js'
import { z } from 'zod'
import type { Database } from '../database.types.js'

export function database() {
  return createClient<Database>(
    z.url().parse(process.env.SUPABASE_URL),
    z.string().min(1).parse(process.env.SUPABASE_SERVICE_ROLE_KEY),
    {
      auth: { persistSession: false, autoRefreshToken: false },
    },
  )
}

export type DatabaseClient = ReturnType<typeof database>
