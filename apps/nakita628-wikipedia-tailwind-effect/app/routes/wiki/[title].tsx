import { zValidator } from '@hono/zod-validator'
import { Effect } from 'effect'
import { createRoute } from 'honox/factory'
import * as z from 'zod'

import * as PageUseCase from '@/app/api/usecases'
import { makeWikiPath } from '@/app/components/wiki-path'
import WikitextView from '@/app/components/wikitext-view'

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
 * Read a page.
 *
 * - A title written another way than the page's own (`/wiki/hono`, spaces for `_`) moves to the
 *   canonical URL with 301, so a page has one address.
 * - A redirect page (`#REDIRECT [[Target]]`) sends the reader on to its target, which says where
 *   they came from. Only one hop is followed, so a redirect to itself or a chain cannot loop;
 *   `?redirect=no` shows the redirect page itself (to edit it).
 * - A title with no page yet answers 404 with a link to create it; a title the contract rejects
 *   (`PageTitle` in main.tsp) answers a plain 404.
 */
export default createRoute(
  zValidator('param', z.object({ title: TitleSchema }).readonly(), (result, c) => {
    if (!result.success) {
      return c.notFound()
    }
    return undefined
  }),
  // A malformed query value is ignored (`.catch`), not an error: it only changes what is shown.
  zValidator(
    'query',
    z
      .object({
        redirect: z.literal('no').optional().catch(undefined).meta({
          description: '`no` shows a redirect page itself instead of following it.',
          example: 'no',
        }),
        redirectedfrom: TitleSchema.optional().catch(undefined).meta({
          description: 'The redirect page the reader came through.',
          example: 'Honojs',
        }),
      })
      .readonly(),
  ),
  async (c) => {
    const data = { ...c.req.valid('param'), ...c.req.valid('query') }
    const article = await Effect.runPromise(
      PageUseCase.readArticleByTitle({ namespace: 0, title: data.title }).pipe(
        Effect.catchTag('NotFoundError', () => Effect.succeed(null)),
      ),
    )
    const redirectedFrom =
      data.redirectedfrom === undefined ? null : data.redirectedfrom.replaceAll('_', ' ')
    const redirectedNotice =
      redirectedFrom === null ? null : (
        <p class="-mt-2 mb-3 text-sm text-wiki-muted">
          (Redirected from{' '}
          <a class="text-wiki-link" href={`${makeWikiPath(redirectedFrom)}?redirect=no`}>
            {redirectedFrom}
          </a>
          )
        </p>
      )
    if (article === null) {
      const display = data.title.replaceAll('_', ' ')
      c.status(404)
      return c.render(
        <div>
          <h1 class="mb-3 border-b border-wiki-border pb-1 font-serif text-3xl">{display}</h1>
          {redirectedNotice}
          <p class="text-sm">
            There is no page with this title yet.{' '}
            <a class="text-wiki-link" href={makeWikiPath(display, '/edit')}>
              Create this page
            </a>
            .
          </p>
        </div>,
        { title: display },
      )
    }
    const canonical = makeWikiPath(article.displayTitle)
    // Compare the title itself: makeWikiPath turns spaces into `_`, so it would hide `/wiki/A%20B`.
    if (data.title !== article.displayTitle.replaceAll(' ', '_')) {
      const search = new URLSearchParams({
        ...(data.redirect === undefined ? {} : { redirect: data.redirect }),
        ...(data.redirectedfrom === undefined ? {} : { redirectedfrom: data.redirectedfrom }),
      }).toString()
      return c.redirect(search === '' ? canonical : `${canonical}?${search}`, 301)
    }
    if (article.redirectTo !== null && data.redirect === undefined && redirectedFrom === null) {
      return c.redirect(
        `${makeWikiPath(article.redirectTo)}?redirectedfrom=${encodeURIComponent(data.title)}`,
      )
    }
    return c.render(
      <article>
        <nav class="mb-3 flex gap-4 border-b border-wiki-border pb-1 text-sm">
          <span class="font-bold">Read</span>
          <a class="text-wiki-link" href={makeWikiPath(article.displayTitle, '/edit')}>
            Edit
          </a>
          <a class="text-wiki-link" href={makeWikiPath(article.displayTitle, '/history')}>
            View history
          </a>
        </nav>
        <h1 class="mb-3 font-serif text-3xl">{article.displayTitle}</h1>
        {redirectedNotice}
        {article.redirectTo === null ? null : (
          <p class="mb-3 text-sm">
            Redirect to:{' '}
            <a class="text-wiki-link" href={makeWikiPath(article.redirectTo)}>
              {article.redirectTo}
            </a>
          </p>
        )}
        <WikitextView blocks={article.blocks} />
        {article.categories.length === 0 ? null : (
          <p class="mt-8 border border-wiki-border bg-wiki-surface p-2 text-sm">
            Categories: {article.categories.join(' | ')}
          </p>
        )}
        <p class="mt-4 text-xs text-wiki-muted">
          This page was last edited on{' '}
          {article.latestRevision.createdAt.toISOString().slice(0, 16).replace('T', ' ')} (UTC) by{' '}
          {article.latestRevision.author ?? 'an anonymous user'}.
        </p>
      </article>,
      { title: article.displayTitle },
    )
  },
)
