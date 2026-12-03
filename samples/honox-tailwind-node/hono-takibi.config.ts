import { defineConfig } from 'hono-takibi'

export default defineConfig({
  input: 'main.tsp',
  output: 'app/backend/routes/index.ts',
  basePath: '/api',
  pathAlias: '@/app/backend/',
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
  exportSchemas: true,
  docs: {
    output: 'api.md',
    curl: true,
    baseUrl: 'http://localhost:8787',
  },
})
