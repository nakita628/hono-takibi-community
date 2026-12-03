import { defineConfig } from '@pandacss/dev'

export default defineConfig({
  presets: ['@pandacss/preset-base', '@pandacss/preset-panda'],
  preflight: true,
  include: ['./app/**/*.{ts,tsx}'],
  exclude: ['./app/styled-system/**'],
  outdir: 'app/styled-system',
})
