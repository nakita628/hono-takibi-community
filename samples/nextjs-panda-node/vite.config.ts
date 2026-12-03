import { defineConfig } from 'vite-plus'

// Next.js builds this app; Vite+ only formats, lints and type-checks it (`vp check`).
// Generated files are neither formatted nor linted.
const ignorePatterns = [
  '**/node_modules/**',
  '.next/**',
  'next-env.d.ts',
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
})
