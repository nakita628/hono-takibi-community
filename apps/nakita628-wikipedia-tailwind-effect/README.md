# nakita628-wikipedia-tailwind-effect

A small wiki in the style of Wikipedia: HonoX + Tailwind CSS on Cloudflare Workers, with D1, Effect,
Better Auth and Formisch. Anyone can read, create and edit pages; signing in is optional and
credits your edits to your username.

## Getting started

```sh
pnpm install
cp .env.example .env  # local development values; they work as they are
pnpm generate         # generate migrations in drizzle/ from app/db/schema.ts (not committed)
pnpm local:migrate    # apply the migrations to the local D1
pnpm dev              # http://localhost:8787
```

## After changing a source file

| Changed         | Run                                                                                           |
| --------------- | --------------------------------------------------------------------------------------------- |
| `schema.prisma` | `pnpm prisma:generate` (ER.svg and app/db/schema.ts) → `pnpm generate` → `pnpm local:migrate` |
| `main.tsp`      | `pnpm takibi` (routes, client and SWR hooks)                                                  |

## Checks

```sh
pnpm check     # fmt + lint (including the custom rules) + type check; fixes what it can
pnpm test
pnpm lint:tsp  # lint main.tsp
pnpm knip
```

## Production

Set `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_DATABASE_ID` and `CLOUDFLARE_API_TOKEN` in `.env` to the
production values, then:

```sh
pnpm migrate      # apply drizzle/ to the remote D1 (drizzle.config.ts validates the values)
pnpm run deploy
```

`BETTER_AUTH_SECRET` is a Cloudflare secret in production (`openssl rand -base64 32`).
