import { zValidator } from '@hono/zod-validator'
import { Effect } from 'effect'
import { createRoute } from 'honox/factory'
import * as z from 'zod'

import * as PageUseCase from '@/app/api/usecases'
import { makeWikiPath } from '@/app/components/wiki-path'

/** Pages listed per index page. */
const ROWS = 100

/** The page index: every page, most recently edited first, `ROWS` at a time (`?page=2` for more). */
export default createRoute(
  // A malformed page number falls back to the first page (`.catch`).
  zValidator(
    'query',
    z
      .object({
        page: z.coerce.number().int().min(1).catch(1).meta({
          description: 'Index page number, from 1 (most recently edited first).',
          example: 2,
        }),
      })
      .readonly(),
  ),
  async (c) => {
    const data = c.req.valid('query')
    const [pages, next] = await Effect.runPromise(
      Effect.all([
        PageUseCase.readPages({ page: data.page, rows: ROWS }),
        // The first page of the next index page, if any (with rows = 1, page N starts at offset N - 1).
        PageUseCase.readPages({ page: data.page * ROWS + 1, rows: 1 }),
      ]),
    )
    return c.render(
      <div>
        <h1 class="mb-4 border-b border-wiki-border pb-1 font-serif text-3xl">All pages</h1>
        {pages.length === 0 && data.page === 1 ? (
          <p class="text-sm">
            There are no pages yet.{' '}
            <a class="text-wiki-link" href={makeWikiPath('Main Page', '/edit')}>
              Create the main page
            </a>
            .
          </p>
        ) : (
          <ul class="space-y-1 text-sm">
            {pages.map((page) => (
              <li key={page.id}>
                <a class="text-wiki-link" href={makeWikiPath(page.displayTitle)}>
                  {page.displayTitle}
                </a>{' '}
                <span class="text-wiki-muted">
                  ({page.updatedAt.toISOString().slice(0, 16).replace('T', ' ')} UTC)
                </span>
              </li>
            ))}
          </ul>
        )}
        <nav class="mt-4 flex gap-4 text-sm">
          {data.page === 1 ? null : (
            <a class="text-wiki-link" href={`/?page=${String(data.page - 1)}`}>
              Previous page
            </a>
          )}
          {next.length > 0 ? (
            <a class="text-wiki-link" href={`/?page=${String(data.page + 1)}`}>
              Next page
            </a>
          ) : null}
        </nav>
      </div>,
      { title: 'All pages' },
    )
  },
)
