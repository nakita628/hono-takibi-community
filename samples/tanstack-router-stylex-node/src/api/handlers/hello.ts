import type { RouteHandler } from '@hono/zod-openapi'

import type { getHelloRoute } from '@/api/routes'
import { MessageSchema } from '@/api/routes'

/** `GET /api/hello`: returns a greeting message. */
export const getHelloRouteHandler: RouteHandler<typeof getHelloRoute> = (c) => {
  return c.json(MessageSchema.parse({ message: 'Hono🔥' }), 200)
}
