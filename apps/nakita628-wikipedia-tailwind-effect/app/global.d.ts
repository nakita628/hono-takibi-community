// The empty named import is what makes this file a module, so `declare module 'hono'` below
// augments the real package instead of declaring a new one that shadows it.
// oxlint-disable-next-line import/no-empty-named-blocks, unicorn/require-module-specifiers
import type {} from 'hono'

import type { Env } from '@/app/lib/auth'

declare module 'hono' {
  // HonoX routes take no Env type parameter, so the session that sessionMiddleware sets is
  // declared here for every context.
  interface ContextVariableMap {
    session: Env['Variables']['session']
  }

  interface ContextRenderer {
    // Declaration merging needs an interface; a type alias cannot augment hono's ContextRenderer.
    // oxlint-disable-next-line typescript/prefer-function-type
    (content: string | Promise<string>, props?: { title?: string }): Response | Promise<Response>
  }
}
