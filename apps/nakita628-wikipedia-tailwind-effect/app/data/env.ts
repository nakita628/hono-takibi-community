import { env as cloudflareEnv } from 'cloudflare:workers'
import * as z from 'zod'

const EnvSchema = z
  .object({
    BETTER_AUTH_SECRET: z
      .string({ error: 'BETTER_AUTH_SECRET is not set (copy .env.example to .env)' })
      .min(32, 'BETTER_AUTH_SECRET must be at least 32 characters (openssl rand -base64 32)')
      .meta({
        description:
          'The key Better Auth signs session cookies with. Locally from `.env`; in production a Cloudflare secret.',
        example: 'q5FvZ0m3Yt1sL8kN2pR7wX4cB6dE9gH0jK1lM2nO3pQ=',
      }),
  })
  .readonly()
  .meta({
    title: 'Worker environment',
    description:
      'The environment variables this Worker needs. Parsed once when the module loads, so a missing or short secret fails at startup instead of on a request.',
  })

const result = EnvSchema.safeParse(cloudflareEnv)

if (!result.success) {
  throw new Error(`Invalid environment variables: ${result.error.message}`)
}

export const env = result.data
