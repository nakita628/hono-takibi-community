import { cloudflare } from '@cloudflare/vite-plugin'
import tailwindcss from '@tailwindcss/vite'
import honox from 'honox/vite'
import { defineConfig } from 'vite-plus'

import { preset } from './lint/preset'

export default defineConfig(({ mode }) => ({
  ...preset({ tailwind: true, lintIgnore: ['lint/**'] }),
  plugins: [
    // SWR imports `react`: resolve it to hono/jsx, whose hooks it then uses - the DOM runtime for
    // the browser, the string renderer for the server. `resolve.alias` cannot differ per
    // environment, so this is done in `resolveId`.
    {
      name: 'hono-jsx-alias',
      enforce: 'pre',
      resolveId(id, importer) {
        if (id !== 'react' && id !== 'react-dom' && id !== 'use-sync-external-store/shim') {
          return undefined
        }
        const jsx = this.environment.config.consumer === 'client' ? 'hono/jsx/dom' : 'hono/jsx'
        return this.resolve(jsx, importer, { skipSelf: true })
      },
    },
    // HonoX's own dev server is switched off: cloudflare() runs app/server.ts in workerd instead.
    honox({ devServer: { exclude: [/.*/u] } }),
    tailwindcss(),
    // The Worker is built as the `ssr` environment, which is what HonoX's island transform targets.
    // `vp test` runs in mode `test`: the Cloudflare plugin cannot share Vitest's dev server, and the
    // unit tests cover pure functions only, so it is left out there.
    ...(mode === 'test' ? [] : [cloudflare({ viteEnvironment: { name: 'ssr' } })]),
  ],
  resolve: { tsconfigPaths: true },
  // The browser bundle (islands + stylesheet) goes to dist/client/static with fixed names that
  // app/routes/_renderer.tsx links to.
  environments: {
    // Optimize HonoX's imports up front. Found lazily, they trigger a re-optimization and a reload on
    // a cold start (on the server, workerd then asks for a chunk that no longer exists).
    ssr: {
      optimizeDeps: {
        include: [
          '@better-auth/drizzle-adapter',
          '@formisch/honox',
          '@hono/zod-openapi',
          '@hono/zod-validator',
          '@paralleldrive/cuid2',
          'drizzle-orm',
          'drizzle-orm/d1',
          'drizzle-orm/sqlite-core',
          'better-auth',
          'better-auth/api',
          'better-auth/client',
          'effect',
          'valibot',
          'zod',
          'hono',
          'hono/client',
          'hono/jsx',
          'hono/factory',
          'hono/http-exception',
          'hono/jsx-renderer',
          'hono/jsx/jsx-dev-runtime',
          'honox/factory',
          'honox/vite/components',
          'swr > dequal/lite',
        ],
        // Pre-bundled, SWR would be fixed to the real `react`, bypassing hono-jsx-alias.
        exclude: ['swr'],
      },
    },
    client: {
      optimizeDeps: {
        include: [
          '@formisch/honox',
          'better-auth/client',
          'valibot',
          'hono/client',
          'hono/jsx',
          'hono/jsx/dom',
          'hono/jsx/jsx-dev-runtime',
          'honox/vite/components',
          'swr > dequal/lite',
        ],
        exclude: ['swr'],
      },
      build: {
        rollupOptions: {
          input: { client: 'app/client.ts', style: 'app/style.css' },
          output: {
            entryFileNames: 'static/[name].js',
            chunkFileNames: 'static/[name]-[hash].js',
            assetFileNames: 'static/[name].[ext]',
          },
        },
      },
    },
  },
  test: { include: ['app/**/*.test.ts'] },
}))
