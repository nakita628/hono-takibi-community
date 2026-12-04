import 'dotenv/config'
import { defineConfig } from 'drizzle-kit'
import * as z from 'zod'

const Credential = z.string().min(1).meta({
  description: 'A credential for reaching the remote D1.',
  example: '0123456789abcdef0123456789abcdef',
})

const CloudflareEnv = z
  .object({
    CLOUDFLARE_ACCOUNT_ID: Credential,
    CLOUDFLARE_DATABASE_ID: Credential,
    CLOUDFLARE_API_TOKEN: Credential,
  })
  .readonly()
  .meta({
    description: 'The environment variables drizzle-kit uses to reach the remote D1.',
    example: {
      CLOUDFLARE_ACCOUNT_ID: '0123456789abcdef0123456789abcdef',
      CLOUDFLARE_DATABASE_ID: '00000000-0000-0000-0000-000000000000',
      CLOUDFLARE_API_TOKEN: 'cloudflare-api-token',
    },
  })

const result = CloudflareEnv.safeParse(process.env)

if (!result.success) {
  throw new Error(`Invalid environment variables: ${result.error.message}`)
}

const env = result.data

export default defineConfig({
  out: './drizzle',
  schema: './app/db/schema.ts',
  dialect: 'sqlite',
  driver: 'd1-http',
  dbCredentials: {
    accountId: env.CLOUDFLARE_ACCOUNT_ID,
    databaseId: env.CLOUDFLARE_DATABASE_ID,
    token: env.CLOUDFLARE_API_TOKEN,
  },
})
