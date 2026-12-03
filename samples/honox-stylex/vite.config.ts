import { cloudflare } from '@cloudflare/vite-plugin'
import stylex from '@stylexjs/unplugin'
import honox from 'honox/vite'
import { defineConfig } from 'vite-plus'

// Generated files are neither formatted nor linted.
const ignorePatterns = [
  '**/node_modules/**',
  '**/dist/**',
  'app/backend/routes/index.ts',
  '.cloudflare/**',
]

// StyleX's Vite plugin compiles `stylex.create` in the JS. Its own CSS output is dropped:
// postcss.config.cjs writes the rules from every source file into the linked stylesheet, whereas
// the plugin would only collect what one build sees and rename the stylesheet it appends to.
function stylexCompileOnly() {
  const { generateBundle: _generate, writeBundle: _write, ...plugin } = stylex.vite()
  return plugin
}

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
    stylexCompileOnly(),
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
        ],
      },
    },
    client: {
      optimizeDeps: {
        include: [
          '@stylexjs/stylex',
          'hono/client',
          'hono/jsx',
          'hono/jsx/jsx-dev-runtime',
          'honox/vite/components',
        ],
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
