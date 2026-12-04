---
name: hono-app-setup
description: Interactively create a Hono-backed app in this pnpm + Vite+ workspace. Asks the user (AskUserQuestion) for the frontend (TanStack Router, React Router, HonoX, Vinext, Next.js), the CSS engine (Tailwind CSS or Panda CSS), the runtime (Cloudflare Workers via the cf CLI, or Node.js with a Docker image) and the app name, then generates samples/<name> from the verified templates and verifies it. Use when asked to create, scaffold or bootstrap an app, or to add a Cloudflare / Node / Docker target.
---

# Hono app setup

Every app has the same shape: a **Hono API under `/api`** generated from TypeSpec (`main.tsp`) by
`hono-takibi`, a frontend that calls it through a typed `hc` client, one CSS engine, and one
runtime. The verified templates live in `samples/` - **copy the closest sample, rename it, and
change only what differs**. Do not invent new files or extra configs.

## 0. Ask the user for the settings (always)

Never guess the settings, and do not take them from arguments or earlier conversation: ask every
time with the `AskUserQuestion` tool, in the user's language, and wait for the answers before
touching any file.

**Call 1** - two questions in one call:

| Header | Question | Options (label - description) |
| --- | --- | --- |
| Framework | Which frontend framework? | TanStack Router - SPA, file-based routes · React Router - SPA, routes in `main.tsx` · HonoX - SSR + islands on Hono · Vinext - Next.js App Router on Vite, **Cloudflare only** (Next.js App Router → `nextjs`, Node only, is reached through *Other*) |
| CSS | Which CSS engine? | Tailwind CSS · Panda CSS · StyleX |

`AskUserQuestion` allows at most 4 options, so Next.js is listed in the Vinext option's
description; accept "Next.js" / "nextjs" typed in *Other*.

**Call 2** - the questions that depend on call 1:

| Header | Asked when | Options |
| --- | --- | --- |
| Runtime | TanStack Router, React Router or HonoX | Cloudflare Workers (`cf deploy`) · Node.js + Docker |
| App name | always | first option: the default `<framework>-<css>` + `-node` for Node (e.g. `honox-panda-node`), marked *(Recommended)*; the user types another name through *Other* |

Vinext → Cloudflare and Next.js → Node.js are fixed: do not ask, but state it in the question
text of the app-name question ("Vinext runs on Cloudflare Workers only").

Then validate before generating:

- The name is lowercase kebab-case (`^[a-z][a-z0-9-]*$`); a Node app's name ends in `-node`
  (add the suffix and say so if missing).
- `samples/<name>` must not exist. If it does, ask (one `AskUserQuestion`) whether to pick another
  name or overwrite it - never overwrite without that answer.
- Echo the final choice in one line (`honox + panda + node -> samples/honox-panda-node`) and go on.

## 1. Pick the template

| Framework | Cloudflare Workers | Node.js + Docker |
| --- | --- | --- |
| TanStack Router (SPA) | `tanstack-router-{tailwind,panda,stylex}` | `tanstack-router-{tailwind,panda,stylex}-node` |
| React Router (SPA, library mode) | `react-router-{tailwind,panda,stylex}` | `react-router-{tailwind,panda,stylex}-node` |
| HonoX (SSR + islands) | `honox-{tailwind,panda,stylex}` | `honox-{tailwind,panda,stylex}-node` |
| Vinext | `vinext-{tailwind,panda,stylex}` | - (Vinext is Cloudflare only) |
| Next.js | - (Next.js is Node only) | `nextjs-{tailwind,panda,stylex}-node` |

One app = one runtime. A Node app is the Cloudflare app's twin with the `-node` suffix; never put
both runtimes in one app (no second vite config, no second server entry).

```bash
rsync -a --exclude node_modules --exclude dist --exclude .next --exclude .cloudflare \
  --exclude styled-system --exclude routeTree.gen.ts --exclude .wrangler --exclude next-env.d.ts \
  --exclude AGENTS.md samples/<template>/ samples/<new-app>/
grep -rl '<template>' samples/<new-app> | xargs sed -i 's/<template>/<new-app>/g'   # name, worker name, Docker tags
# Cloudflare and Node twins differ in files, not only names: always copy the template that
# matches the chosen runtime, never convert one into the other.
pnpm install && pnpm --filter <new-app> takibi
```

## 2. Workspace rules

- pnpm workspace (`apps/*` for apps, `samples/*` for templates), versions shared through the `catalog:` in `pnpm-workspace.yaml`
  (`typescript`, `vite-plus`, `@types/node`, `@typespec/*`). The `vite` override points at
  Vite+'s core so every plugin shares one Vite. Add other deps with `pnpm add <pkg>` (latest);
  `minimumReleaseAge` may refuse a version published in the last 24 h - take the previous one.
- Toolchain: Vite+ (`vp dev`, `vp build`, `vp preview`, `vp check --fix`). fmt/lint config lives in
  each app's `vite.config.ts` (`fmt` + `lint` blocks, generated files in `ignorePatterns`).
  Next.js builds with `next`; its `vite.config.ts` only holds fmt/lint for `vp check`.
- Port **8787** for Cloudflare and Next.js apps (`--host` / `--hostname 0.0.0.0` in dev; Next.js reads `PORT` in production). Vite + Node apps use Vite's and the plugin's defaults: dev 5173, production 3000.
- `@/*` -> `./src/*` (HonoX: `@/*` -> `./*`, so imports read `@/app/...`).
- tsconfig (same set in every app; copy it from a sample): the bundler compiles, `tsc` only
  checks - `module: preserve`, `noEmit`, `isolatedModules`, `verbatimModuleSyntax`,
  `erasableSyntaxOnly`, `moduleDetection: force`, `noUncheckedSideEffectImports`; `strict` plus
  `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitReturns`,
  `noImplicitOverride`, `noFallthroughCasesInSwitch`, `noPropertyAccessFromIndexSignature`,
  `noUnused*`, `allowUnreachableCode/allowUnusedLabels: false`. `types` lists only the runtime
  (`vite-plus/client`, plus `node` for Node apps); `include` is the source dir + root `*.ts`
  (+ `.cloudflare/types` on Cloudflare). HonoX adds `jsxImportSource: hono/jsx`; Next.js keeps
  the keys `next` writes (`plugins`, `incremental`, `esModuleInterop`, `.next/**/types`).
  Under `noImplicitReturns`, a hook that returns on one branch ends the other with
  `return undefined`.
- TypeSpec linting is out of scope.

## 3. The API

- `main.tsp` -> `hono-takibi.config.ts` -> `src/api/routes/index.ts` (generated, readonly, not
  linted). Handlers in `src/api/handlers/*.ts` are written by hand and keep their content when
  `takibi` re-runs. `pathAlias` is a **top-level** config key.
- `src/api/index.ts` creates `app = new OpenAPIHono({ defaultHook })` at the **root**, sets
  `app.onError`, then `export const api = app.basePath('/api').openapi(...)`. Keeping `app` at the
  root lets an entry add `app.get('*', ...)`; `api` (shared router) is what `hc` is typed with.
- HonoX follows `hono-100-apps`: the API lives in `app/api` (`app/api/routes`, `app/api/handlers`)
  with **no basePath** (`export const api = app.openapi(...)`), is mounted on `/api` by the file
  route `app/routes/api/index.ts`. Its takibi config has no top-level `basePath`; instead
  `client: { output: 'app/lib/client.ts', baseUrl: '/api' }` generates `hcWithType('/api')`
  (hono-takibi 0.35.25+), and `docs.baseUrl` ends in `/api`.
- Data fetching: SPAs use TanStack Query (`tanstack-query` in the takibi config), HonoX uses
  **SWR** (`swr: { output: 'app/hooks/index.ts' }`; islands call `useGetHello({ swr: { enabled } })`).
  The hooks file is generated (in `ignorePatterns`).
- Errors are RFC 9457 `application/problem+json`.

## 4. Entries and CSS (link the stylesheet, do not import it)

| App | Entry | Stylesheet |
| --- | --- | --- |
| SPA on Cloudflare | `index.html` -> `src/main.tsx`; Worker `src/index.ts` = `export default app` | `<link href="/src/style.css" rel="stylesheet" />` in `index.html` |
| SPA on Node | `src/index.tsx`: `app.get('*', reactRenderer(({ children }) => <html>…<body>{children}</body></html>), (c) => c.render(<div id="root" />))` from `@hono/react-renderer`, `export default app` | `<link href={PROD ? '/static/style.css' : '/src/style.css'}>`; client build input `{ main: 'src/main.tsx', style: 'src/style.css' }` (an object, so the server build does not merge it) |
| HonoX on Cloudflare | `app/server.ts` (`createApp()`) | plain `<link>`/`<script>` with `PROD ? '/static/…' : '/app/…'`; fixed names from `environments.client.build` |
| HonoX on Node | same | `<Link href="/app/style.css">` / `<Script src="/app/client.ts">` from `honox/server` |
| Vinext | `src/app/layout.tsx` | `import styleHref from '@/style.css?url'` + `<link href={styleHref}>` |
| Next.js | `src/app/layout.tsx` | `import '@/style.css'` - the only way Next.js loads global CSS |

- HonoX + SWR: SWR imports `react`; the inline `hono-jsx-alias` plugin in `vite.config.ts` resolves `react`, `react-dom`
  and `use-sync-external-store/shim` to `hono/jsx/dom` for the browser and `hono/jsx` for the
  server (by `this.environment.config.consumer`; `resolve.alias` cannot differ per environment).
  `swr` is in `optimizeDeps.exclude` (pre-bundled it keeps the real React; `swr > dequal/lite` is
  included instead) and, on Node, in `ssr.noExternal`. Node HonoX lists its browser deps in
  `optimizeDeps.include` (`hono/client`, `hono/jsx`, `hono/jsx/dom`, `hono/jsx/jsx-dev-runtime`,
  `honox/client`, `honox/vite/components`), or a cold dev start fails the first island import.
  No `react` package is used at runtime (pnpm installs it only as SWR's peer).
- `src/main.tsx` assembles the app: QueryClient + router + providers. Root element check:
  ```tsx
  const rootElement = document.getElementById('root')
  if (rootElement === null) {
    throw new Error('Root element not found')
  }
  ```
  Node SPAs (no `index.html`) start `main.tsx` with `import '@vitejs/plugin-react/preamble'`.
- React Router is used as a library (`createBrowserRouter` in `main.tsx`): no
  `react-router.config.ts`, no framework mode.
- Vinext / Next.js: Hono is mounted by `src/app/api/[[...route]]/route.ts` with `handle(app)` from
  `hono/vercel`.

## 5. CSS engines

- **Tailwind**: `@tailwindcss/vite` (Next.js: `@tailwindcss/postcss` in `postcss.config.mjs`);
  `src/style.css` = `@import 'tailwindcss';`; `fmt.sortTailwindcss` points at it.
- **Panda**: `panda.config.ts` **must list** `presets: ['@pandacss/preset-base',
  '@pandacss/preset-panda']` (Panda 2 has no implicit presets: without them `orange.500` is
  emitted verbatim and shorthands like `bg` do not type-check); `postcss.config.cjs` with
  `@pandacss/dev/postcss`; `style.css` = `@layer reset, base, tokens, recipes, utilities;`;
  `"prepare": "panda codegen"`; `styled-system` is generated (gitignored, not linted). Use full
  property names (`background`, `paddingInline`).
- **StyleX**: styles are `stylex.create` objects applied with `{...stylex.props(styles.x)}` (also in
  hono/jsx, which renders `className` as `class`). The CSS always comes from
  `@stylexjs/postcss-plugin`: `postcss.config.cjs` compiles every file under `src/` (HonoX:
  `app/`) and replaces the `@stylex;` line in the linked `style.css`. The JS is compiled by
  `@stylexjs/unplugin` (Vite, listed first in `plugins`) with its `generateBundle`/`writeBundle`
  hooks set to `undefined` in `vite.config.ts`. Its own CSS output would collect
  only what one build sees (a HonoX client build misses the server routes), and it would rename
  the stylesheet, which breaks Vite's CSS entries ("Cannot read properties of undefined (reading
  'viteMetadata')") and the fixed `/static/style.css` link. Next.js compiles with `.babelrc`
  (`next/babel` + `@stylexjs/babel-plugin`; Next.js rejects `.cjs`/`.mjs` Babel configs) and uses
  the same `postcss.config.cjs`. HonoX on Cloudflare adds `@stylexjs/stylex` to both
  `optimizeDeps.include` lists. Dev deps: `@stylexjs/unplugin` (not Next.js),
  `@stylexjs/babel-plugin`, `@stylexjs/postcss-plugin`; dependency: `@stylexjs/stylex`.

## 6. Cloudflare Workers (cf CLI, no Wrangler)

- `cloudflare.config.ts` (`import { defineConfig } from 'cf/config'`): `worker.name`,
  `compatibilityDate`, `compatibilityFlags: ['nodejs_compat']`, `entrypoint` (a path string),
  SPA: `assets.notFoundHandling: 'single-page-application'`.
- Dev deps: `cf`, `@cloudflare/vite-plugin` **2.x** (the rc line; 1.x cannot write cf's Build
  Output). Do not add `wrangler`, `wrangler.jsonc` or `@hono/vite-dev-server/cloudflare` (it needs
  Wrangler).
- Scripts: `dev: vp dev --host --port 8787`, `build: vp build` (writes `.cloudflare/output`),
  `preview: vp preview --port 8787` (needs a build first; `dev` clears the output),
  `deploy: cf deploy`.
- Entrypoints: SPA `src/index.ts`; HonoX `app/server.ts` with
  `cloudflare({ viteEnvironment: { name: 'ssr' } })`; Vinext `vinext/server/fetch-handler` with
  `cloudflare({ viteEnvironment: { name: 'rsc', childEnvironments: ['ssr'] } })`.
- HonoX on workerd: `honox({ devServer: { exclude: [/.*/] } })` hands requests to the Worker, and
  `environments.ssr.optimizeDeps.include` / `environments.client.optimizeDeps.include` list
  `@hono/zod-openapi`, `hono/client`, `hono/jsx`, `hono/jsx-renderer`,
  `hono/jsx/jsx-dev-runtime`, `honox/factory`, `honox/vite/components` (client also
  `hono/jsx/dom`; both `swr > dequal/lite`, with `exclude: ['swr']`). Without it a cold start
  re-optimizes mid-request and workerd asks for a deleted chunk.
- Vinext 1.4+: run it through Vite (`vp dev` / `vp build`); `vinext dev --hostname` is gone.

## 7. Node.js and Docker

- SPA / HonoX: `@hono/vite-dev-server` in dev, `@hono/vite-build/node` with
  `build({ staticRoot: './dist', shutdownTimeoutMs: 10_000 })` -> one bundled `dist/index.js` +
  `dist/static`. **Default ports**: `vp dev --host` (5173), the built server 3000 (no `port`
  option, no `--port`); the Dockerfile `EXPOSE`s / probes 3000 and `docker:start` maps 3000. No
  hand-written start hook. Keep `shutdownTimeoutMs`: it is what adds the SIGTERM handler -
  without it node, PID 1 in the container, ignores `docker stop` and is killed after 10 s
  (measured). `build: vp build --mode client && vp build`,
  `start: node dist/index.js`; the image copies only `dist` (no node_modules).
- Next.js: `output: 'standalone'` + `outputFileTracingRoot` = repo root; `start: next start`;
  the image copies `.next/standalone` and `.next/static` and runs `samples/<app>/server.js` with
  `HOSTNAME=0.0.0.0`.
- **Every Node app has its own `Dockerfile`** (no shared root Dockerfile; the app name is written
  in it). Build context is the repo root (the lockfile lives there):
  `docker build -f Dockerfile -t <app> ../..`. Copy a sibling's Dockerfile and rename. It must:
  - be multi-stage `deps` -> `build` -> `runtime`; copy manifests (and `panda.config.ts`) before
    the source, `pnpm install --frozen-lockfile --filter <app>` with the store on a
    `--mount=type=cache` (never in a layer), `CI=true`, pnpm version pinned;
  - build on `node:<ver>-trixie-slim`, run on `gcr.io/distroless/nodejs24-debian13:nonroot`, both
    pinned by tag + digest;
  - keep files root-owned, `USER 65532:65532`, `NODE_ENV=production` (Next.js also `PORT=8787`), `EXPOSE`,
    a Node `fetch` `HEALTHCHECK` on `/api/hello`, OCI labels from build args placed last,
    exec-form `CMD` so SIGTERM reaches the server;
  - pass `docker build --check` with no warnings. `docker:start` runs
    `--read-only --cap-drop ALL --security-opt no-new-privileges` with memory/pids limits.

## 8. .gitignore

Generated output stays out of git: `node_modules`, `dist`, `.next`, `.vinext`, `.cloudflare`,
`.wrangler`, `.tanstack`, `routeTree.gen.ts`, `styled-system`, `next-env.d.ts`, `*.tsbuildinfo`,
`samples/*/AGENTS.md` (rewritten by `next dev`), secrets (`.env*`, `.dev.vars*`, keep
`*.example`). Mirror build-only exclusions in `.dockerignore`. After a build, `git status` must
show only source files.

## 9. Verify before reporting done

1. `pnpm --filter <app> check` and `pnpm --filter <app> build` pass.
2. `dev` and `preview` / `start` (on the app's port): `curl localhost:<port>/api/hello` -> `{"message":"Hono🔥"}`,
   `/api/<unknown>` -> 404 (Node SPAs answer it with the HTML shell, 200), and in a browser the page is styled, the button fetches the message
   and the console has no errors. Start dev from a cold cache (`rm -rf node_modules/.vite`) once.
3. Node apps: `docker:build`, `docker:start`; probe from a sidecar container, wait for `healthy`,
   `docker stop` returns at once; then `docker:clean`.

Say plainly what was not verified (e.g. `cf deploy` without a Cloudflare account).

## 10. Report

End with: the settings chosen, the path created, the commands to run it (`dev`, `build`,
`preview`/`start`, `deploy` or `docker:build`/`docker:start`), and what was verified.
