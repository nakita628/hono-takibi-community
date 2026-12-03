import type { RouteHandler } from '@hono/zod-openapi'

import type { getHelloRoute } from '@/app/backend/routes'
import { MessageSchema } from '@/app/backend/routes'

/** `GET /api/hello`: returns a greeting message. */
export const getHelloRouteHandler: RouteHandler<typeof getHelloRoute> = (c) => {
  return c.json(MessageSchema.parse({ message: 'Hono🔥' }), 200)
}
