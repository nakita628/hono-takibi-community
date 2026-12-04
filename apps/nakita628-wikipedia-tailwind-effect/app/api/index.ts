import { OpenAPIHono } from '@hono/zod-openapi'
import { Effect } from 'effect'
import { HTTPException } from 'hono/http-exception'

import {
  getPagesIdRevisionsRouteHandler,
  getPagesIdRouteHandler,
  getPagesLookupRouteHandler,
  getPagesRouteHandler,
  getRevisionsIdRouteHandler,
  postPagesRouteHandler,
  putPagesIdRouteHandler,
} from '@/app/api/handlers'
import {
  getPagesIdRevisionsRoute,
  getPagesIdRoute,
  getPagesLookupRoute,
  getPagesRoute,
  getRevisionsIdRoute,
  postPagesRoute,
  putPagesIdRoute,
  SessionCookieAuthSecurityScheme,
} from '@/app/api/routes'
import { auth, type Env } from '@/app/lib/auth'

export const app = new OpenAPIHono<Env>({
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
        } as const,
        422,
        { 'Content-Type': 'application/problem+json' },
      )
    }
    return undefined
  },
})

app.onError((err, c) => {
  // Hono throws a 4xx HTTPException for a body it cannot read (malformed JSON, wrong Content-Type)
  // before the zod validator runs. That is the client's mistake, so it is a 422 like any other
  // invalid request, not a 500.
  if (err instanceof HTTPException && err.status < 500) {
    return c.json(
      {
        type: '/problems/validation-failed',
        title: 'Validation Failed',
        status: 422,
        detail: 'The request body could not be read.',
        instance: c.req.path,
        errors: [],
      } as const,
      422,
      { 'Content-Type': 'application/problem+json' },
    )
  }
  Effect.runSync(Effect.logError('unhandled error', err))
  return c.json(
    {
      type: '/problems/internal-server-error',
      title: 'Internal Server Error',
      status: 500,
      detail: 'An unexpected error occurred.',
      instance: c.req.path,
    } as const,
    500,
    { 'Content-Type': 'application/problem+json' },
  )
})

// The scheme each route's `security` names (main.tsp: @useAuth(NoAuth | SessionCookieAuth)).
app.openAPIRegistry.registerComponent(
  'securitySchemes',
  'SessionCookieAuth',
  SessionCookieAuthSecurityScheme,
)
// Better Auth's own endpoints (sign-up, sign-in, sign-out, session), outside main.tsp.
app.on(['GET', 'POST'], '/auth/*', (c) => auth.handler(c.req.raw))

export const api = app
  .openapi(getPagesRoute, getPagesRouteHandler)
  .openapi(postPagesRoute, postPagesRouteHandler)
  .openapi(getPagesLookupRoute, getPagesLookupRouteHandler)
  .openapi(getPagesIdRoute, getPagesIdRouteHandler)
  .openapi(putPagesIdRoute, putPagesIdRouteHandler)
  .openapi(getPagesIdRevisionsRoute, getPagesIdRevisionsRouteHandler)
  .openapi(getRevisionsIdRoute, getRevisionsIdRouteHandler)
