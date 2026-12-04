import { Effect } from 'effect'
import * as z from 'zod'

import * as ArticleDomain from '@/app/api/domain'
import { NotFoundError } from '@/app/api/errors'
import * as PageService from '@/app/api/services'
import * as RevisionService from '@/app/api/services'

const ReadRevisionsInput = z
  .object({
    pageId: z.string().meta({ description: 'Page ID.', example: 'p1b2c3d4e5f6g7h8i9j0k1l2' }),
    page: z.number().meta({ description: 'Page number, from 1.', example: 1 }),
    rows: z.number().meta({ description: 'Rows per page.', example: 50 }),
  })
  .readonly()
  .meta({
    description: "Input for reading a page's history",
    example: { pageId: 'p1b2c3d4e5f6g7h8i9j0k1l2', page: 1, rows: 50 },
  })

/**
 * Read one page of a page's history, newest first.
 *
 * ```mermaid
 * sequenceDiagram
 *   participant U as readRevisions
 *   participant S as PageService (D1)
 *   participant R as RevisionService (D1)
 *   U->>S: readPage
 *   alt no page
 *     Note over U: fail with NotFoundError
 *   end
 *   U->>R: readRevisionSummaries (limit = rows, offset = (page - 1) * rows)
 * ```
 *
 * @param input.pageId - page ID
 * @param input.page - page number, from 1
 * @param input.rows - rows per page
 * @returns an Effect of the revision summaries (`RevisionSummary` in the contract)
 * @throws NotFoundError when the page does not exist (→ 404)
 * @throws DatabaseError when D1 fails (→ 503)
 */
export function readRevisions(input: z.infer<typeof ReadRevisionsInput>) {
  return Effect.gen(function* () {
    const { pageId, page, rows } = input
    const record = yield* PageService.readPage({ pageId })
    if (record === undefined) {
      return yield* Effect.fail(new NotFoundError({ message: 'Page not found.' }))
    }
    return yield* RevisionService.readRevisionSummaries({
      pageId: record.id,
      limit: rows,
      offset: (page - 1) * rows,
    })
  })
}

const ReadRevisionInput = z
  .object({
    revisionId: z.string().meta({
      description: 'Revision ID.',
      example: 'r1b2c3d4e5f6g7h8i9j0k1l2',
    }),
  })
  .readonly()
  .meta({
    description: 'Input for reading a revision',
    example: { revisionId: 'r1b2c3d4e5f6g7h8i9j0k1l2' },
  })

/**
 * Read one revision of a page, rendered, and whether it is the page's current revision.
 *
 * ```mermaid
 * sequenceDiagram
 *   participant U as readRevision
 *   participant S as PageService (D1)
 *   participant R as RevisionService (D1)
 *   U->>R: readRevision
 *   alt no revision
 *     Note over U: fail with NotFoundError
 *   end
 *   U->>S: readPage
 *   U->>R: readLatestRevision
 *   U->>S: readExistingKeys
 *   Note over U: makeRevisionView (isLatest = its ID is the latest)
 * ```
 *
 * @param input.revisionId - revision ID
 * @returns an Effect of the revision (`Revision` in the contract)
 * @throws NotFoundError when the revision does not exist (→ 404)
 * @throws DatabaseError when D1 fails (→ 503)
 */
export function readRevision(input: z.infer<typeof ReadRevisionInput>) {
  return Effect.gen(function* () {
    const revision = yield* RevisionService.readRevision({ revisionId: input.revisionId })
    if (revision === undefined) {
      return yield* Effect.fail(new NotFoundError({ message: 'Revision not found.' }))
    }
    const page = yield* PageService.readPage({ pageId: revision.pageId })
    const latest = yield* RevisionService.readLatestRevision({ pageId: revision.pageId })
    if (page === undefined || latest === undefined) {
      return yield* Effect.fail(new NotFoundError({ message: 'Revision not found.' }))
    }
    const existingKeys = yield* PageService.readExistingKeys({
      keys: ArticleDomain.makeLinkedKeys({ body: revision.body }),
    })
    return ArticleDomain.makeRevisionView({
      page,
      revision,
      latestRevisionId: latest.id,
      existingKeys,
    })
  })
}
