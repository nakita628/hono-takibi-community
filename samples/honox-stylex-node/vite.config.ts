import build from '@hono/vite-build/node'
import stylex from '@stylexjs/unplugin'
import honox from 'honox/vite'
import { defineConfig } from 'vite-plus'

// Generated files are neither formatted nor linted.
const ignorePatterns = [
  '**/node_modules/**',
  '**/dist/**',
  'app/api/routes/index.ts',
  'app/hooks/index.ts',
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
    // Dev runs app/server.ts. `--mode client` builds the islands and the stylesheet into dist/static.
    honox({ client: { input: ['/app/client.ts', '/app/style.css'] } }),
    // `vp build`: app/server.ts plus static file serving and the start code, bundled with every
    // dependency into dist/index.js (no node_modules at runtime).
    // Listens on the default port 3000. shutdownTimeoutMs adds the SIGTERM handler: without it node
    // (PID 1 in the container) ignores `docker stop` and is killed after 10 s mid-request.
    build({ staticRoot: './dist', shutdownTimeoutMs: 10_000 }),
  ],
  resolve: { tsconfigPaths: true },
  // SWR goes through Vite (and so hono-jsx-alias) everywhere: not pre-bundled for the browser, not
  // left to Node's own `import` on the server. The browser's other deps are optimized up front:
  // found lazily, they trigger a re-optimization that fails the first island import.
  optimizeDeps: {
    include: [
      '@stylexjs/stylex',
      'hono/client',
      'hono/jsx',
      'hono/jsx/dom',
      'hono/jsx/jsx-dev-runtime',
      'honox/client',
      'honox/vite/components',
      'swr > dequal/lite',
    ],
    exclude: ['swr'],
  },
  ssr: { noExternal: ['swr'] },
})
