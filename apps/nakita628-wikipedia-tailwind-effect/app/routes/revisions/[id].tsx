import { zValidator } from '@hono/zod-validator'
import { Effect } from 'effect'
import { createRoute } from 'honox/factory'
import * as z from 'zod'

import * as RevisionUseCase from '@/app/api/usecases'
import { makeWikiPath } from '@/app/components/wiki-path'
import WikitextView from '@/app/components/wikitext-view'

const RevisionIdSchema = z
  .cuid2()
  .brand<'RevisionId'>()
  .meta({ description: 'Revision ID (cuid2)', example: 'r1b2c3d4e5f6g7h8i9j0k1l2' })

/** One revision of a page, with a notice when it is not the current version. */
export default createRoute(
  zValidator('param', z.object({ id: RevisionIdSchema }).readonly(), (result, c) => {
    if (!result.success) {
      return c.notFound()
    }
    return undefined
  }),
  async (c) => {
    const data = c.req.valid('param')
    const revision = await Effect.runPromise(
      RevisionUseCase.readRevision({ revisionId: data.id }).pipe(
        Effect.catchTag('NotFoundError', () => Effect.succeed(null)),
      ),
    )
    if (revision === null) {
      return c.notFound()
    }
    return c.render(
      <article>
        <h1 class="mb-3 font-serif text-3xl">{revision.displayTitle}</h1>
        <p class="mb-4 border border-wiki-border bg-wiki-surface p-2 text-sm">
          Revision as of {revision.summary.createdAt.toISOString().slice(0, 16).replace('T', ' ')}{' '}
          (UTC) by {revision.summary.author ?? 'an anonymous user'}.{' '}
          {revision.isLatest ? (
            'This is the current revision.'
          ) : (
            <a class="text-wiki-link" href={makeWikiPath(revision.displayTitle)}>
              View the current revision
            </a>
          )}{' '}
          <a class="text-wiki-link" href={makeWikiPath(revision.displayTitle, '/history')}>
            View history
          </a>
        </p>
        <WikitextView blocks={revision.blocks} />
      </article>,
      { title: `${revision.displayTitle} (revision)` },
    )
  },
)
