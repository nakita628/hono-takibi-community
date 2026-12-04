import { zValidator } from '@hono/zod-validator'
import { createRoute } from 'honox/factory'
import * as z from 'zod'

import { makeWikiPath } from '@/app/components/wiki-path'

const TitleSchema = z
  .string()
  .trim()
  .min(1)
  .max(255)
  .regex(/^[^#<>[\]|{}/]+$/u)
  .brand<'PageTitle'>()
  .meta({
    description: 'Page title (1-255 characters, none of # < > [ ] | { } /)',
    example: 'Hono',
  })

/**
 * The header's "Go" box: open the page with the typed title (its view offers to create it).
 * A title the contract rejects (`PageTitle` in main.tsp) goes back to the page index.
 */
export default createRoute(
  zValidator('query', z.object({ title: TitleSchema }).readonly(), (result, c) => {
    if (!result.success) {
      return c.redirect('/')
    }
    return undefined
  }),
  (c) => {
    const data = c.req.valid('query')
    return c.redirect(makeWikiPath(data.title))
  },
)
