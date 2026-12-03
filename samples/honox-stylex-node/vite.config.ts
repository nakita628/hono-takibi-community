import build from '@hono/vite-build/node'
import stylex from '@stylexjs/unplugin'
import honox from 'honox/vite'
import { defineConfig } from 'vite-plus'

// Generated files are neither formatted nor linted.
const ignorePatterns = ['**/node_modules/**', '**/dist/**', 'app/backend/routes/index.ts']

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
    // Dev runs app/server.ts. `--mode client` builds the islands and the stylesheet into dist/static.
    honox({ client: { input: ['/app/client.ts', '/app/style.css'] } }),
    // `vp build`: app/server.ts plus static file serving and the start code, bundled with every
    // dependency into dist/index.js (no node_modules at runtime).
    // Listens on the default port 3000. shutdownTimeoutMs adds the SIGTERM handler: without it node
    // (PID 1 in the container) ignores `docker stop` and is killed after 10 s mid-request.
    build({ staticRoot: './dist', shutdownTimeoutMs: 10_000 }),
  ],
  resolve: { tsconfigPaths: true },
})
