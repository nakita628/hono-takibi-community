import { hc } from 'hono/client'

import type { api } from '@/app/backend'

export const client = hc<typeof api>('/api')
