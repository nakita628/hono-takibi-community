// The empty named import is what makes this file a module, so `declare module 'hono'` below
// augments the real package instead of declaring a new one that shadows it.
// oxlint-disable-next-line import/no-empty-named-blocks, unicorn/require-module-specifiers
import type {} from 'hono'

declare module 'hono' {
  interface ContextRenderer {
    (content: string | Promise<string>, props?: { title?: string }): Response | Promise<Response>
  }
}
