import { defineConfig } from 'cf/config'

export default defineConfig({
  worker: {
    name: 'honox-stylex',
    compatibilityDate: '2026-11-27',
    compatibilityFlags: ['nodejs_compat'],
    entrypoint: 'app/server.ts',
  },
})
