import { zValidator } from '@hono/zod-validator'
import { Effect } from 'effect'
import { createRoute } from 'honox/factory'
import * as z from 'zod'

import * as PageUseCase from '@/app/api/usecases'
import { makeWikiPath } from '@/app/components/wiki-path'
import EditForm from '@/app/islands/edit-form'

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

/** The notations the wikitext parser understands, shown above the editor. */
const MARKUP = [
  '== Heading ==',
  "'''bold'''",
  "''italic''",
  '* list item',
  ': quote',
  '[[Page|label]]',
  '[https://example.com label]',
  '[[Category:Name]]',
] as const

/**
 * Edit a page, or create it when no page has this title yet. A title written another way than an
 * existing page's own moves to the canonical URL with 301. A title the contract rejects
 * (`PageTitle` in main.tsp) answers 404, so the editor never opens for a page that cannot be saved.
 */
export default createRoute(
  zValidator('param', z.object({ title: TitleSchema }).readonly(), (result, c) => {
    if (!result.success) {
      return c.notFound()
    }
    return undefined
  }),
  async (c) => {
    const data = c.req.valid('param')
    const article = await Effect.runPromise(
      PageUseCase.readArticleByTitle({ namespace: 0, title: data.title }).pipe(
        Effect.catchTag('NotFoundError', () => Effect.succeed(null)),
      ),
    )
    const display = article?.displayTitle ?? data.title.replaceAll('_', ' ')
    // A title written another way than the existing page's own moves to the canonical URL.
    if (article !== null && data.title !== display.replaceAll(' ', '_')) {
      return c.redirect(makeWikiPath(display, '/edit'), 301)
    }
    return c.render(
      <div>
        <nav class="mb-3 flex gap-4 border-b border-wiki-border pb-1 text-sm">
          <a class="text-wiki-link" href={makeWikiPath(display)}>
            Read
          </a>
          <span class="font-bold">Edit</span>
          {article === null ? null : (
            <a class="text-wiki-link" href={makeWikiPath(display, '/history')}>
              View history
            </a>
          )}
        </nav>
        <h1 class="mb-3 font-serif text-2xl">
          {article === null ? `Creating ${display}` : `Editing ${display}`}
        </h1>
        <p class="mb-3 border border-wiki-border bg-wiki-surface p-2 text-xs text-wiki-muted">
          Markup:{' '}
          {MARKUP.map((markup, index) => (
            <>
              {index === 0 ? null : ' / '}
              <code>{markup}</code>
            </>
          ))}
        </p>
        {c.var.session === null ? (
          <p class="mb-3 text-sm text-wiki-muted">
            You are not signed in. Your edit will be saved as anonymous;{' '}
            <a class="text-wiki-link" href="/login">
              sign in
            </a>{' '}
            to have it credited to your username.
          </p>
        ) : null}
        <EditForm
          pageId={article?.id ?? null}
          title={display}
          initialBody={article?.body ?? ''}
          baseRevisionId={article?.latestRevision.id ?? null}
          redirectTo={makeWikiPath(display)}
        />
      </div>,
      { title: `Editing ${display}` },
    )
  },
)
