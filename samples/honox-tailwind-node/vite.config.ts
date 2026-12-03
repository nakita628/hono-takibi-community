import build from '@hono/vite-build/node'
import tailwindcss from '@tailwindcss/vite'
import honox from 'honox/vite'
import { defineConfig } from 'vite-plus'

// Generated files are neither formatted nor linted.
const ignorePatterns = ['**/node_modules/**', '**/dist/**', 'app/backend/routes/index.ts']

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

export default defineConfig({
  fmt: {
    printWidth: 100,
    singleQuote: true,
    semi: false,
    sortPackageJson: true,
    sortImports: {},
    sortTailwindcss: { stylesheet: './app/style.css', functions: ['cn', 'clsx', 'cva', 'twMerge'] },
    ignorePatterns: [...ignorePatterns, 'api.md'],
  },
  lint: {
    ignorePatterns,
    options: { typeAware: true, typeCheck: true },
  },
  plugins: [
    // Dev runs app/server.ts. `--mode client` builds the islands and the stylesheet into dist/static.
    honox({ client: { input: ['/app/client.ts', '/app/style.css'] } }),
    tailwindcss(),
    // `vp build`: app/server.ts plus static file serving and the start code, bundled with every
    // dependency into dist/index.js (no node_modules at runtime).
    build({ staticRoot: './dist', entryContentAfterHooks: [startServer] }),
  ],
  resolve: { tsconfigPaths: true },
})
