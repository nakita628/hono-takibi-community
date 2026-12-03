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
    vinext(),
    // The RSC environment is the Worker; SSR runs inside it.
    cloudflare({ viteEnvironment: { name: 'rsc', childEnvironments: ['ssr'] } }),
  ],
  resolve: { tsconfigPaths: true },
})
