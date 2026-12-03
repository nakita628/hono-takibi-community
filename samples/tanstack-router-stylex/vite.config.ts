import { cloudflare } from '@cloudflare/vite-plugin'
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
    tanstackRouter({ target: 'react', autoCodeSplitting: true }),
    react(),
    cloudflare(),
  ],
  resolve: { tsconfigPaths: true },
})
