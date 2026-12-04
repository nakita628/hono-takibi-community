import { Effect } from 'effect'
import * as z from 'zod'

import * as ArticleDomain from '@/app/api/domain'
import * as TitleDomain from '@/app/api/domain'
import { ConflictError, InvalidTitleError, NotFoundError } from '@/app/api/errors'
import * as PageService from '@/app/api/services'
import * as RevisionService from '@/app/api/services'

const ReadPagesInput = z
  .object({
    namespace: z.number().optional().meta({
      description: 'Only pages in this namespace; all namespaces when omitted.',
      example: 0,
    }),
    page: z.number().meta({ description: 'Page number, from 1.', example: 1 }),
    rows: z.number().meta({ description: 'Rows per page.', example: 50 }),
  })
  .readonly()
  .meta({ description: 'Input for reading the page index', example: { page: 1, rows: 50 } })

/**
 * Read one page of the page index, most recently edited first.
 *
 * ```mermaid
 * sequenceDiagram
 *   participant U as readPages
 *   participant S as PageService (D1)
 *   U->>S: readPageSummaries (limit = rows, offset = (page - 1) * rows)
 *   S-->>U: rows
 *   Note over U: makeDisplayTitle for each row
 * ```
 *
 * @param input.namespace - only pages in this namespace (all when omitted)
 * @param input.page - page number, from 1
 * @param input.rows - rows per page
 * @returns an Effect of the page summaries (`PageSummary` in the contract)
 * @throws DatabaseError when D1 fails (→ 503)
 */
export function readPages(input: z.infer<typeof ReadPagesInput>) {
  return Effect.gen(function* () {
    const { namespace, page, rows } = input
    const summaries = yield* PageService.readPageSummaries({
      ...(namespace === undefined ? {} : { namespace }),
      limit: rows,
      offset: (page - 1) * rows,
    })
    return summaries.map(
      (summary) =>
        ({
          id: summary.id,
          ns: summary.namespace,
          title: summary.title,
          displayTitle: TitleDomain.makeDisplayTitle({
            namespace: summary.namespace,
            title: summary.title,
          }),
          updatedAt: summary.updatedAt ?? new Date(0),
        }) as const,
    )
  })
}

const ReadArticleInput = z
  .object({
    pageId: z.string().meta({ description: 'Page ID.', example: 'p1b2c3d4e5f6g7h8i9j0k1l2' }),
  })
  .readonly()
  .meta({
    description: 'Input for reading an article',
    example: { pageId: 'p1b2c3d4e5f6g7h8i9j0k1l2' },
  })

/**
 * Read a page with its current revision, rendered.
 *
 * ```mermaid
 * sequenceDiagram
 *   participant U as readArticle
 *   participant S as PageService (D1)
 *   participant R as RevisionService (D1)
 *     U->>S: PageService.readPage
 *     alt no page
 *       S-->>U: undefined
 *       Note over U: fail with NotFoundError
 *     end
 *     U->>R: RevisionService.readLatestRevision
 *     Note over U: makeLinkedKeys lists the pages the body links to
 *     U->>S: PageService.readExistingKeys
 *     Note over U: makeArticle renders the body and colors the links
 * ```
 *
 * @param input.pageId - page ID
 * @returns an Effect of the article (`Article` in the contract)
 * @throws NotFoundError when the page does not exist (→ 404)
 * @throws DatabaseError when D1 fails (→ 503)
 */
export function readArticle(input: z.infer<typeof ReadArticleInput>) {
  return Effect.gen(function* () {
    const page = yield* PageService.readPage({ pageId: input.pageId })
    if (page === undefined) {
      return yield* Effect.fail(new NotFoundError({ message: 'Page not found.' }))
    }
    const revision = yield* RevisionService.readLatestRevision({ pageId: page.id })
    if (revision === undefined) {
      return yield* Effect.fail(new NotFoundError({ message: 'Page not found.' }))
    }
    const existingKeys = yield* PageService.readExistingKeys({
      keys: ArticleDomain.makeLinkedKeys({ body: revision.body }),
    })
    return ArticleDomain.makeArticle({ page, revision, existingKeys })
  })
}

const ReadArticleByTitleInput = z
  .object({
    namespace: z.number().meta({
      description: 'Namespace used when the title has no namespace prefix.',
      example: 0,
    }),
    title: z.string().meta({
      description: 'Title as typed (normalized here).',
      example: 'Hono (web framework)',
    }),
  })
  .readonly()
  .meta({
    description: 'Input for reading an article by its title',
    example: { namespace: 0, title: 'Hono (web framework)' },
  })

/**
 * Read a page by its title (normalized the same way it was created), with its current revision.
 *
 * ```mermaid
 * sequenceDiagram
 *   participant U as readArticleByTitle
 *   participant S as PageService (D1)
 *   participant R as RevisionService (D1)
 *   Note over U: makeTitleKey normalizes the title
 *     U->>S: PageService.readPageByKey
 *     alt no page
 *       S-->>U: undefined
 *       Note over U: fail with NotFoundError
 *     end
 *     U->>R: RevisionService.readLatestRevision
 *     Note over U: makeLinkedKeys lists the pages the body links to
 *     U->>S: PageService.readExistingKeys
 *     Note over U: makeArticle renders the body and colors the links
 * ```
 *
 * @param input.namespace - namespace used when the title has no prefix
 * @param input.title - title as typed
 * @returns an Effect of the article (`Article` in the contract)
 * @throws NotFoundError when no page has that title (→ 404)
 * @throws DatabaseError when D1 fails (→ 503)
 */
export function readArticleByTitle(input: z.infer<typeof ReadArticleByTitleInput>) {
  return Effect.gen(function* () {
    const key = TitleDomain.makeTitleKey({ title: input.title, namespace: input.namespace })
    const page = yield* PageService.readPageByKey(key)
    if (page === undefined) {
      return yield* Effect.fail(new NotFoundError({ message: 'Page not found.' }))
    }
    const revision = yield* RevisionService.readLatestRevision({ pageId: page.id })
    if (revision === undefined) {
      return yield* Effect.fail(new NotFoundError({ message: 'Page not found.' }))
    }
    const existingKeys = yield* PageService.readExistingKeys({
      keys: ArticleDomain.makeLinkedKeys({ body: revision.body }),
    })
    return ArticleDomain.makeArticle({ page, revision, existingKeys })
  })
}

const CreateArticleInput = z
  .object({
    namespace: z.number().meta({
      description: 'Namespace used when the title has no namespace prefix.',
      example: 0,
    }),
    title: z.string().meta({
      description: 'Title as typed (normalized here).',
      example: 'Hono (web framework)',
    }),
    body: z.string().meta({
      description: 'Body of the first revision (wikitext).',
      example: 'Hono is a small, fast web framework.',
    }),
    comment: z.string().meta({ description: 'Edit summary.', example: 'Create the page' }),
    isMinor: z.boolean().meta({ description: 'Whether it is a minor edit.', example: false }),
    user: z
      .object({
        id: z.string().meta({ description: 'User ID.', example: 'u1b2c3d4e5f6g7h8i9j0k1l2' }),
        name: z.string().meta({ description: 'Display name.', example: 'Alice' }),
      })
      .readonly()
      .nullable()
      .meta({ description: 'The signed-in user saving it (null for an anonymous edit).' }),
  })
  .readonly()
  .meta({
    description: 'Input for creating a page',
    example: {
      namespace: 0,
      title: 'Hono (web framework)',
      body: 'Hono is a small, fast web framework.',
      comment: 'Create the page',
      isMinor: false,
      user: { id: 'u1b2c3d4e5f6g7h8i9j0k1l2', name: 'Alice' },
    },
  })

/**
 * Create a page with its first revision. The title is normalized first (MediaWiki style), so
 * `hono_(web framework)` and `Hono (web framework)` name the same page.
 *
 * ```mermaid
 * sequenceDiagram
 *   participant U as createArticle
 *   participant S as PageService (D1)
 *   Note over U: makeTitleKey normalizes the title
 *   alt empty title or unsupported namespace
 *     Note over U: fail with InvalidTitleError
 *   end
 *   U->>S: readPageByKey
 *   alt the page exists
 *     Note over U: fail with ConflictError
 *   end
 *   U->>S: readExistingKeys (before the write: a failure here saves nothing)
 *   Note over U: makeRevisionSizes (parent size 0)
 *   U->>S: createPage (page + first revision in one batch)
 *   alt another request created it first
 *     S-->>U: UniqueConstraintError
 *     Note over U: fail with ConflictError
 *   end
 *   Note over U: makeArticle (a link to the new page itself counts as existing)
 * ```
 *
 * @param input.namespace - namespace used when the title has no prefix
 * @param input.title - title as typed
 * @param input.body - body of the first revision
 * @param input.comment - edit summary
 * @param input.isMinor - whether it is a minor edit
 * @param input.user - the signed-in user (null for an anonymous edit), recorded as the author
 * @returns an Effect of the new article (`Article` in the contract)
 * @throws InvalidTitleError when the title is empty after normalization or its namespace is not supported (→ 422)
 * @throws ConflictError when a page with that title already exists (→ 409)
 * @throws DatabaseError when D1 fails (→ 503)
 */
export function createArticle(input: z.infer<typeof CreateArticleInput>) {
  return Effect.gen(function* () {
    const key = TitleDomain.makeTitleKey({ title: input.title, namespace: input.namespace })
    if (key.title === '') {
      return yield* Effect.fail(new InvalidTitleError({ message: 'Title is required' }))
    }
    if (!TitleDomain.readNamespaceSupport({ namespace: key.namespace })) {
      return yield* Effect.fail(
        new InvalidTitleError({ message: 'This namespace is not supported' }),
      )
    }
    const existing = yield* PageService.readPageByKey(key)
    if (existing !== undefined) {
      return yield* Effect.fail(
        new ConflictError({ message: 'A page with this title already exists.' }),
      )
    }
    // Read before the write, so a failure here answers an error without having saved the page.
    const existingKeys = yield* PageService.readExistingKeys({
      keys: ArticleDomain.makeLinkedKeys({ body: input.body }),
    })
    const sizes = ArticleDomain.makeRevisionSizes({ body: input.body, parentByteSize: 0 })
    const created = yield* PageService.createPage({
      namespace: key.namespace,
      title: key.title,
      body: input.body,
      comment: input.comment,
      isMinor: input.isMinor,
      byteSize: sizes.byteSize,
      userId: input.user?.id ?? null,
    }).pipe(
      Effect.catchTag('UniqueConstraintError', () =>
        Effect.fail(new ConflictError({ message: 'A page with this title already exists.' })),
      ),
    )
    if (created.page === undefined || created.revision === undefined) {
      return yield* Effect.die('D1 returned no row for an insert that succeeded')
    }
    return ArticleDomain.makeArticle({
      page: created.page,
      revision: { ...created.revision, author: input.user?.name ?? null },
      existingKeys: [...existingKeys, `${key.namespace}:${key.title}`],
    })
  })
}

const UpdateArticleInput = z
  .object({
    pageId: z.string().meta({ description: 'Page ID.', example: 'p1b2c3d4e5f6g7h8i9j0k1l2' }),
    baseRevisionId: z.string().meta({
      description: 'The revision the edit started from.',
      example: 'r0a1b2c3d4e5f6g7h8i9j0k1',
    }),
    body: z.string().meta({
      description: 'The new body (wikitext).',
      example: 'Hono is a small, fast web framework.',
    }),
    comment: z.string().meta({
      description: 'Edit summary.',
      example: 'Add a section about supported runtimes',
    }),
    isMinor: z.boolean().meta({ description: 'Whether it is a minor edit.', example: false }),
    user: z
      .object({
        id: z.string().meta({ description: 'User ID.', example: 'u1b2c3d4e5f6g7h8i9j0k1l2' }),
        name: z.string().meta({ description: 'Display name.', example: 'Alice' }),
      })
      .readonly()
      .nullable()
      .meta({ description: 'The signed-in user saving it (null for an anonymous edit).' }),
  })
  .readonly()
  .meta({
    description: 'Input for saving an edit',
    example: {
      pageId: 'p1b2c3d4e5f6g7h8i9j0k1l2',
      baseRevisionId: 'r0a1b2c3d4e5f6g7h8i9j0k1',
      body: 'Hono is a small, fast web framework.',
      comment: 'Expand the lead',
      isMinor: false,
      user: null,
    },
  })

/**
 * Save an edit as a new revision, unless someone saved a newer revision since the editor loaded
 * the page (an edit conflict). The conflict check happens in the same statement as the write
 * (RevisionService.createRevision), so two editors saving at once cannot both win.
 *
 * ```mermaid
 * sequenceDiagram
 *   participant U as updateArticle
 *   participant S as PageService (D1)
 *   participant R as RevisionService (D1)
 *   U->>S: readPage
 *   alt no page
 *     Note over U: fail with NotFoundError
 *   end
 *   U->>R: readLatestRevision
 *   alt the latest is not baseRevisionId
 *     Note over U: fail with ConflictError
 *   end
 *   U->>S: readExistingKeys (before the write: a failure here saves nothing)
 *   alt the body is the same as the latest
 *     Note over U: a null edit: no revision is saved; return the page as it is
 *   end
 *   Note over U: makeRevisionSizes against the latest revision
 *   U->>R: createRevision (inserts only if the base is still the latest)
 *   alt someone saved first
 *     R-->>U: undefined
 *     Note over U: fail with ConflictError
 *   end
 *   Note over U: makeArticle
 * ```
 *
 * @param input.pageId - page ID
 * @param input.baseRevisionId - the revision the edit started from
 * @param input.body - the new body
 * @param input.comment - edit summary
 * @param input.isMinor - whether it is a minor edit
 * @param input.user - the signed-in user (null for an anonymous edit), recorded as the author
 * @returns an Effect of the updated article (`Article` in the contract)
 * @throws NotFoundError when the page does not exist (→ 404)
 * @throws ConflictError when the base revision is no longer the current one (→ 409)
 * @throws DatabaseError when D1 fails (→ 503)
 */
export function updateArticle(input: z.infer<typeof UpdateArticleInput>) {
  return Effect.gen(function* () {
    const page = yield* PageService.readPage({ pageId: input.pageId })
    if (page === undefined) {
      return yield* Effect.fail(new NotFoundError({ message: 'Page not found.' }))
    }
    const latest = yield* RevisionService.readLatestRevision({ pageId: page.id })
    if (latest === undefined) {
      return yield* Effect.fail(new NotFoundError({ message: 'Page not found.' }))
    }
    if (latest.id !== input.baseRevisionId) {
      return yield* Effect.fail(
        new ConflictError({
          message: 'The page was edited by someone else since you started editing.',
        }),
      )
    }
    // Read before the write, so a failure here answers an error without having saved the revision.
    const existingKeys = yield* PageService.readExistingKeys({
      keys: ArticleDomain.makeLinkedKeys({ body: input.body }),
    })
    // A null edit (the body did not change) saves no revision, as on Wikipedia: the history only
    // records changes, and the summary of an edit that changed nothing would describe nothing.
    if (input.body === latest.body) {
      return ArticleDomain.makeArticle({ page, revision: latest, existingKeys })
    }
    const sizes = ArticleDomain.makeRevisionSizes({
      body: input.body,
      parentByteSize: latest.byteSize,
    })
    const revision = yield* RevisionService.createRevision({
      pageId: page.id,
      baseRevisionId: latest.id,
      userId: input.user?.id ?? null,
      body: input.body,
      comment: input.comment,
      isMinor: input.isMinor,
      byteSize: sizes.byteSize,
      byteDiff: sizes.byteDiff,
    })
    if (revision === undefined) {
      return yield* Effect.fail(
        new ConflictError({
          message: 'The page was edited by someone else since you started editing.',
        }),
      )
    }
    return ArticleDomain.makeArticle({
      page,
      revision: { ...revision, author: input.user?.name ?? null },
      existingKeys,
    })
  })
}
