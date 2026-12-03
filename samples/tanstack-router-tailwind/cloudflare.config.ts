import { defineConfig } from 'cf/config'

export default defineConfig({
  worker: {
    name: 'tanstack-router-tailwind',
    compatibilityDate: '2026-11-27',
    compatibilityFlags: ['nodejs_compat'],
    entrypoint: 'src/index.ts',
    assets: {
      notFoundHandling: 'single-page-application',
    },
  },
})
