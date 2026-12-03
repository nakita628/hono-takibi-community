import { cloudflare } from '@cloudflare/vite-plugin'
import stylex from '@stylexjs/unplugin'
import vinext from 'vinext'
import { defineConfig } from 'vite-plus'

// Generated files are neither formatted nor linted.
const ignorePatterns = [
  '**/node_modules/**',
  '**/dist/**',
  '.vinext/**',
  '.cloudflare/**',
  'src/api/routes/index.ts',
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
    vinext(),
    // The RSC environment is the Worker; SSR runs inside it.
    cloudflare({ viteEnvironment: { name: 'rsc', childEnvironments: ['ssr'] } }),
  ],
  resolve: { tsconfigPaths: true },
})
