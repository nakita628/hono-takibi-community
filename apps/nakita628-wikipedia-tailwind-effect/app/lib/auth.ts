import { drizzleAdapter } from '@better-auth/drizzle-adapter'
import { betterAuth } from 'better-auth'
import { APIError } from 'better-auth/api'
import * as z from 'zod'

import { db } from '@/app/api/infra'
import { env } from '@/app/data'
import * as schema from '@/app/db'

const UserNameSchema = z.string().trim().min(1).max(40).meta({
  description: 'Display name, shown as the author of edits (1-40 characters).',
  example: 'Alice',
})

const readUserName = (name: string) => {
  const result = UserNameSchema.safeParse(name)
  if (!result.success) {
    throw new APIError('BAD_REQUEST', { message: 'The username must be 1 to 40 characters.' })
  }
  return result.data
}

export const auth = betterAuth({
  database: drizzleAdapter(db, { provider: 'sqlite', schema }),
  emailAndPassword: { enabled: true },
  secret: env.BETTER_AUTH_SECRET,
  // Better Auth decides both from NODE_ENV, which a Worker does not have, so without these the
  // production session cookie would lack `Secure` and sign-in attempts would not be rate limited.
  // `import.meta.env.PROD` is fixed at build time: false for `pnpm dev`, true for the deployed build.
  advanced: { useSecureCookies: import.meta.env.PROD },
  rateLimit: { enabled: import.meta.env.PROD },
  databaseHooks: {
    user: {
      create: {
        before: (user) => Promise.resolve({ data: { ...user, name: readUserName(user.name) } }),
      },
      update: {
        before: (user) =>
          Promise.resolve({
            data: user.name === undefined ? user : { ...user, name: readUserName(user.name) },
          }),
      },
    },
  },
})

export type Env = {
  Variables: {
    session: typeof auth.$Infer.Session | null
  }
}
