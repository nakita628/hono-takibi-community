import { cloudflare } from '@cloudflare/vite-plugin'
import vinext from 'vinext'
import { defineConfig } from 'vite-plus'

// Generated files are neither formatted nor linted.
const ignorePatterns = [
  '**/node_modules/**',
  '**/dist/**',
  '.vinext/**',
  '.cloudflare/**',
  'src/api/routes/index.ts',
  'src/styled-system/**',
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
    vinext(),
    // The RSC environment is the Worker; SSR runs inside it.
    cloudflare({ viteEnvironment: { name: 'rsc', childEnvironments: ['ssr'] } }),
  ],
  resolve: { tsconfigPaths: true },
})
