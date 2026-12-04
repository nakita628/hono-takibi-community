import { zValidator } from '@hono/zod-validator'
import { Effect } from 'effect'
import { createRoute } from 'honox/factory'
import * as z from 'zod'

import * as PageUseCase from '@/app/api/usecases'
import * as RevisionUseCase from '@/app/api/usecases'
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

/** Revisions shown per history page. */
const ROWS = 50

/**
 * A page's history: its revisions, newest first, each linking to that version, `ROWS` at a time
 * (`?page=2` for older ones). A title written another way than the page's own moves to the
 * canonical URL with 301.
 */
export default createRoute(
  zValidator('param', z.object({ title: TitleSchema }).readonly(), (result, c) => {
    if (!result.success) {
      return c.notFound()
    }
    return undefined
  }),
  // A malformed page number falls back to the first page (`.catch`).
  zValidator(
    'query',
    z
      .object({
        page: z.coerce.number().int().min(1).catch(1).meta({
          description: 'History page number, from 1 (newest first).',
          example: 2,
        }),
      })
      .readonly(),
  ),
  async (c) => {
    const data = { ...c.req.valid('param'), ...c.req.valid('query') }
    const history = await Effect.runPromise(
      Effect.gen(function* () {
        const article = yield* PageUseCase.readArticleByTitle({ namespace: 0, title: data.title })
        const revisions = yield* RevisionUseCase.readRevisions({
          pageId: article.id,
          page: data.page,
          rows: ROWS,
        })
        // The first revision of the next page, if any (with rows = 1, page N starts at offset N - 1).
        const next = yield* RevisionUseCase.readRevisions({
          pageId: article.id,
          page: data.page * ROWS + 1,
          rows: 1,
        })
        return { article, revisions, hasOlder: next.length > 0 }
      }).pipe(Effect.catchTag('NotFoundError', () => Effect.succeed(null))),
    )
    if (history === null) {
      return c.notFound()
    }
    const { article, revisions, hasOlder } = history
    const path = makeWikiPath(article.displayTitle, '/history')
    if (data.title !== article.displayTitle.replaceAll(' ', '_')) {
      return c.redirect(data.page === 1 ? path : `${path}?page=${String(data.page)}`, 301)
    }
    return c.render(
      <div>
        <nav class="mb-3 flex gap-4 border-b border-wiki-border pb-1 text-sm">
          <a class="text-wiki-link" href={makeWikiPath(article.displayTitle)}>
            Read
          </a>
          <a class="text-wiki-link" href={makeWikiPath(article.displayTitle, '/edit')}>
            Edit
          </a>
          <span class="font-bold">View history</span>
        </nav>
        <h1 class="mb-3 font-serif text-2xl">{article.displayTitle}: Revision history</h1>
        <ul class="space-y-1 text-sm">
          {revisions.map((revision) => (
            <li key={revision.id}>
              <a class="text-wiki-link" href={`/revisions/${revision.id}`}>
                {revision.createdAt.toISOString().slice(0, 16).replace('T', ' ')}
              </a>{' '}
              {revision.isMinor ? <b title="This is a minor edit">m</b> : null}{' '}
              <span class="text-wiki-muted">{revision.byteSize} bytes</span>{' '}
              <span class={revision.byteDiff < 0 ? 'text-wiki-red' : 'text-green-700'}>
                ({revision.byteDiff > 0 ? '+' : ''}
                {revision.byteDiff})
              </span>{' '}
              <span>{revision.author ?? 'Anonymous'}</span>{' '}
              {revision.comment === '' ? null : <i>({revision.comment})</i>}
            </li>
          ))}
        </ul>
        <nav class="mt-4 flex gap-4 text-sm">
          {data.page === 1 ? null : (
            <a class="text-wiki-link" href={`${path}?page=${String(data.page - 1)}`}>
              Newer revisions
            </a>
          )}
          {hasOlder ? (
            <a class="text-wiki-link" href={`${path}?page=${String(data.page + 1)}`}>
              Older revisions
            </a>
          ) : null}
        </nav>
      </div>,
      { title: `${article.displayTitle}: Revision history` },
    )
  },
)
