// knip (https://knip.dev) configuration: finds unused files, exports and dependencies.
//
// Approach (following knip's best practices):
// - Keep `entry` / `project` minimal and let the plugins (Vite, Vitest, Drizzle, Prisma, ...) add
//   their own entries.
// - No `ignore`. Anything knip cannot see being read is added as an entry or made visible with a
//   compiler; only what is still left goes into ignoreDependencies / ignoreIssues, with a reason.
// - Entries marked `!` are also checked in production mode (`pnpm knip --production`). Tests and
//   config files are not marked.
// - Configuration hints (an unneeded entry, ...) are errors, so this file does not go stale.

import type { KnipConfig } from 'knip'

export default {
  $schema: 'https://unpkg.com/knip@6/schema.json',
  entry: [
    // The Worker entry. cloudflare.config.ts names it in a string (`entrypoint`), which knip cannot follow.
    'app/server.ts!',
    // The browser entry, loaded by the <script> in app/routes/_renderer.tsx.
    'app/client.ts!',
    // HonoX file-based routes and islands, collected by import.meta.glob inside honox.
    'app/routes/**/*.{ts,tsx}!',
    'app/islands/**/*.tsx!',
    // Config files read by name by tools knip has no plugin for.
    // The Worker config read by cf and @cloudflare/vite-plugin
    'cloudflare.config.ts',
    // The code generation config read by hono-takibi (`pnpm takibi`)
    'hono-takibi.config.ts',
    // The TypeSpec lint config read by `typespeclint/recommended` in tspconfig.yaml
    'typespeclint.config.ts',
    // The API contract. Its `import "..."` lines are read by the compiler below, so knip follows
    // the TypeSpec libraries it depends on.
    'main.tsp',
    // Loaded by the <link rel="stylesheet"> in app/routes/_renderer.tsx; its `@import` is read by the
    // compiler below.
    'app/style.css!',
  ],
  project: ['app/**/*.{ts,tsx,css}!', 'lint/**/*.{js,ts}', '*.{ts,tsp,prisma}'],
  compilers: {
    // Turn TypeSpec's `import "@typespec/http";` into an ES import knip can read.
    tsp: (text: string) =>
      Array.from(text.matchAll(/^import\s+"([^"]+)";/gmu), (match) => `import '${match[1]}'`).join(
        '\n',
      ),
    // Turn CSS `@import 'tailwindcss';` into an ES import (Tailwind v4 is loaded from CSS).
    css: (text: string) =>
      Array.from(
        text.matchAll(/@import\s+['"]([^'"]+)['"]/gu),
        (match) => `import '${match[1]}'`,
      ).join('\n'),
  },
  // Called by `prisma generate` through `generator { provider = "hekireki-..." }` in schema.prisma.
  // Generators in a .prisma file are invisible to knip.
  ignoreDependencies: ['hekireki'],
  // Files hono-takibi generates from main.tsp. They export the whole contract by design, so unused
  // exports are not reported (whether the file itself and its dependencies are used still is).
  ignoreIssues: {
    'app/api/routes/index.ts': ['exports', 'types'],
    'app/hooks/index.ts': ['exports', 'types'],
  },
  // The `catalog:` versions live in the pnpm-workspace.yaml at the repository root, which knip does
  // not read when run from this app. pnpm itself rejects an unresolved catalog reference on install.
  rules: { catalogReferences: 'off' },
  treatConfigHintsAsErrors: true,
} satisfies KnipConfig
