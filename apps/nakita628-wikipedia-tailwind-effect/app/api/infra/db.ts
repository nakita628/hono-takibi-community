import { env } from 'cloudflare:workers'
import { drizzle } from 'drizzle-orm/d1'

import { relations } from '@/app/db'

/**
 * The drizzle client bound to D1 (binding `DB`). Every service issues its queries through it.
 *
 * `relations` (generated from schema.prisma) enables relational queries (`db.query.*`).
 * A failed query is wrapped in DatabaseError by each service's `Effect.tryPromise`.
 */
export const db = drizzle(env.DB, { relations })
