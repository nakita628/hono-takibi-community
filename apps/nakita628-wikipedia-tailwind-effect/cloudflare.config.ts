import 'dotenv/config'
import { bindings, defineConfig } from 'cf/config'

export default defineConfig({
  worker: {
    name: 'nakita628-wikipedia-tailwind-effect',
    compatibilityDate: '2026-11-27',
    compatibilityFlags: ['nodejs_compat'],
    entrypoint: 'app/server.ts',
    env: {
      // drizzle-kit writes migrations to `drizzle/<timestamp>_<name>/migration.sql`;
      // `pnpm local:migrate` applies them to the local D1 under `.cloudflare/state`.
      DB: bindings.d1({
        name: 'nakita628-wikipedia-tailwind-effect',
        // Only the deploy build (`CF_DEPLOY=1`) uses the real D1 ID from `.env`. Everything else
        // (dev, preview, local:migrate) uses a fixed local ID; `cf` rejects all zeros, so it is
        // shaped as a UUID v4.
        id:
          process.env['CF_DEPLOY'] === '1'
            ? (process.env['CLOUDFLARE_DATABASE_ID'] ?? '')
            : '00000000-0000-4000-8000-000000000000',
      }),
      // Better Auth signs session cookies with it. Locally it comes from `.env`; in production it is
      // a Cloudflare secret.
      BETTER_AUTH_SECRET: bindings.secret(),
    },
  },
})
