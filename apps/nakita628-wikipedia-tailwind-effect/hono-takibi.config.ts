import { defineConfig } from 'hono-takibi'

export default defineConfig({
  input: 'main.tsp',
  output: 'app/api/routes/index.ts',
  pathAlias: '@/app/api/',
  readonly: true,
  format: {
    printWidth: 100,
    singleQuote: true,
    semi: false,
    sortImports: {},
  },
  template: {
    routeHandler: true,
  },
  // HonoX mounts the API on /api (app/routes/api/index.ts); the app itself has no basePath.
  client: {
    output: 'app/lib/client.ts',
    baseUrl: '/api',
  },
  swr: {
    output: 'app/hooks/index.ts',
  },
  exportSchemas: true,
  // The routes name `SessionCookieAuth` in their `security`; app/api/index.ts registers the scheme.
  exportSecuritySchemes: true,
  docs: {
    output: 'api.md',
    curl: true,
    baseUrl: 'http://localhost:8787/api',
  },
})
