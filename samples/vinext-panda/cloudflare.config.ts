import { defineConfig } from 'cf/config'

export default defineConfig({
  worker: {
    name: 'vinext-panda',
    compatibilityDate: '2026-11-27',
    compatibilityFlags: ['nodejs_compat'],
    entrypoint: 'vinext/server/fetch-handler',
  },
})
