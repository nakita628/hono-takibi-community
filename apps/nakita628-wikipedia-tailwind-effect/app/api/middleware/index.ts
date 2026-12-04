import { createMiddleware } from 'hono/factory'

import { auth, type Env } from '@/app/lib/auth'

/**
 * Resolves the better-auth session once per request and settles it on Hono's Variables, exactly as
 * https://better-auth.com/docs/integrations/hono describes.
 *
 * An anonymous request is not rejected here: public routes read `c.var.session` as `null`, and an
 * edit saved without a session is recorded as anonymous.
 */
export const sessionMiddleware = createMiddleware<Env>(async (c, next) => {
  const session = await auth.api.getSession({ headers: c.req.raw.headers })

  c.set('session', session)

  await next()
})
