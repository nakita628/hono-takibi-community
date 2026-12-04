import { cloudflare } from '@cloudflare/vite-plugin'
import stylex from '@stylexjs/unplugin'
import honox from 'honox/vite'
import { defineConfig } from 'vite-plus'

// Generated files are neither formatted nor linted.
const ignorePatterns = [
  '**/node_modules/**',
  '**/dist/**',
  'app/api/routes/index.ts',
  'app/hooks/index.ts',
  '.cloudflare/**',
]

export default defineConfig({
  fmt: {
    printWidth: 100,
    singleQuote: true,
    semi: false,
    sortPackageJson: true,
    sortImports: {},
    ignorePatterns: [...ignorePatterns, 'api.md'],
  },
  lint: {
    ignorePatterns,
    options: { typeAware: true, typeCheck: true },
  },
  plugins: [
    // First, so every other plugin (and React Fast Refresh) sees the compiled styles.
    // JS only: postcss.config.cjs writes the CSS, so the plugin's CSS output is switched off.
    { ...stylex.vite(), generateBundle: undefined, writeBundle: undefined },
    // SWR imports `react`: resolve it to hono/jsx, whose hooks it then uses - the DOM runtime for
    // the browser, the string renderer for the server. `resolve.alias` cannot differ per
    // environment, so this is done in `resolveId`.
    {
      name: 'hono-jsx-alias',
      enforce: 'pre',
      resolveId(id: string, importer: string | undefined) {
        if (id !== 'react' && id !== 'react-dom' && id !== 'use-sync-external-store/shim') {
          return undefined
        }
        const jsx = this.environment.config.consumer === 'client' ? 'hono/jsx/dom' : 'hono/jsx'
        return this.resolve(jsx, importer, { skipSelf: true })
      },
    },
    // HonoX's own dev server is switched off: cloudflare() runs app/server.ts in workerd instead.
    honox({ devServer: { exclude: [/.*/] } }),
    // The Worker is built as the `ssr` environment, which is what HonoX's island transform targets.
    cloudflare({ viteEnvironment: { name: 'ssr' } }),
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
          '@hono/zod-openapi',
          '@stylexjs/stylex',
          'hono/client',
          'hono/jsx',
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
          '@stylexjs/stylex',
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
})
