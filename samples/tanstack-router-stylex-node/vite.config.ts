import build from '@hono/vite-build/node'
import devServer from '@hono/vite-dev-server'
import stylex from '@stylexjs/unplugin'
import { tanstackRouter } from '@tanstack/router-plugin/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite-plus'

// Generated files are neither formatted nor linted.
const ignorePatterns = [
  '**/node_modules/**',
  '**/dist/**',
  '**/*.gen.ts',
  'src/api/routes/index.ts',
  'src/hooks/index.ts',
]

// Appended to dist/index.js (`app` is the Hono app's variable name). PORT changes the port. On
// SIGTERM (`docker stop`) in-flight requests finish first; after 10 s the process exits anyway.
function startServer(app: string) {
  return `
import { serve } from '@hono/node-server'
const server = serve({ fetch: ${app}.fetch, port: Number(process.env.PORT ?? 8787) })
const shutdown = () => {
  server.close(() => process.exit(0))
  setTimeout(() => process.exit(1), 10_000).unref()
}
process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)
`
}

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
    tanstackRouter({ target: 'react', autoCodeSplitting: true }),
    react(),
    // Dev: Vite serves the sources and hands everything else (/api and the HTML) to src/index.tsx.
    devServer({ entry: 'src/index.tsx' }),
    // `vp build`: src/index.tsx plus static file serving and the start code, bundled with every
    // dependency into dist/index.js (no node_modules at runtime).
    build({ staticRoot: './dist', entryContentAfterHooks: [startServer] }),
  ],
  resolve: { tsconfigPaths: true },
  // `vp build --mode client`: there is no index.html, so the entries are named here and written to
  // dist/static with fixed names that src/index.tsx links to. An object (not an array), so the
  // server build replaces it instead of merging into it.
  build: {
    outDir: 'dist',
    rollupOptions: {
      input: { main: 'src/main.tsx', style: 'src/style.css' },
      output: {
        entryFileNames: 'static/[name].js',
        chunkFileNames: 'static/[name]-[hash].js',
        assetFileNames: 'static/[name].[ext]',
      },
    },
  },
})
