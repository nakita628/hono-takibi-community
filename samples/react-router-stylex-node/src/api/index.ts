import { OpenAPIHono } from '@hono/zod-openapi'

import { getHelloRouteHandler } from '@/api/handlers'
import { getHelloRoute } from '@/api/routes'

export const app = new OpenAPIHono({
  defaultHook: (result, c) => {
    if (!result.success) {
      return c.json(
        {
          type: '/problems/validation-failed',
          title: 'Validation Failed',
          status: 422,
          detail: 'The request failed validation. See `errors` for the offending fields.',
          instance: c.req.path,
          errors: result.error.issues.map((issue) => ({
            field: issue.path.join('.'),
            message: issue.message,
          })),
        },
        422,
        { 'Content-Type': 'application/problem+json' },
      )
    }
    return undefined
  },
})

app.onError((err, c) => {
  // oxlint-disable-next-line no-console
  console.error(err)
  return c.json(
    {
      type: '/problems/internal-server-error',
      title: 'Internal Server Error',
      status: 500,
      detail: 'An unexpected error occurred.',
      instance: c.req.path,
    },
    500,
    { 'Content-Type': 'application/problem+json' },
  )
})

// `app` stays at the root so the entry can add non-API routes to it; the API lives under /api.
export const api = app.basePath('/api').openapi(getHelloRoute, getHelloRouteHandler)
