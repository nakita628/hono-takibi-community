import * as z from 'zod'

import * as TitleDomain from './title'
import * as WikitextDomain from './wikitext'

const MakeRevisionSummaryInput = z
  .object({
    revision: z
      .object({
        id: z.string().meta({
          description: 'Revision ID.',
          example: 'r1b2c3d4e5f6g7h8i9j0k1l2',
        }),
        parentId: z.string().nullable().meta({
          description: 'The revision this was edited from (null for the first revision).',
          example: 'r0a1b2c3d4e5f6g7h8i9j0k1',
        }),
        body: z.string().meta({
          description: 'The body (wikitext).',
          example: '== Overview ==\nHono is a small, fast web framework.',
        }),
        comment: z.string().meta({
          description: 'Edit summary.',
          example: 'Add a section about supported runtimes',
        }),
        isMinor: z.boolean().meta({ description: 'Whether it is a minor edit.', example: false }),
        byteSize: z.number().meta({ description: 'UTF-8 byte size of the body.', example: 4820 }),
        byteDiff: z.number().meta({
          description: 'Byte size change from the parent revision.',
          example: 312,
        }),
        author: z.string().nullable().meta({
          description: 'Display name of the user who saved it (null for an anonymous edit).',
          example: 'Alice',
        }),
        createdAt: z.date().meta({
          description: 'Creation time.',
          example: new Date('2026-07-28T06:00:00.000Z'),
        }),
      })
      .readonly()
      .meta({
        description: 'The revision to summarize.',
        example: {
          id: 'r1b2c3d4e5f6g7h8i9j0k1l2',
          parentId: null,
          body: 'Hono is a small, fast web framework.',
          comment: 'Create the page',
          isMinor: false,
          byteSize: 36,
          byteDiff: 36,
          author: 'Alice',
          createdAt: new Date('2026-07-28T06:00:00.000Z'),
        },
      }),
  })
  .readonly()
  .meta({
    description: 'Input for building a revision summary',
    example: {
      revision: {
        id: 'r1b2c3d4e5f6g7h8i9j0k1l2',
        parentId: null,
        body: 'Hono is a small, fast web framework.',
        comment: 'Create the page',
        isMinor: false,
        byteSize: 36,
        byteDiff: 36,
        author: 'Alice',
        createdAt: new Date('2026-07-28T06:00:00.000Z'),
      },
    },
  })

/**
 * Drop the body from a revision: the shape a page history lists.
 *
 * @param input.revision - the revision row
 * @returns the revision's metadata (`RevisionSummary` in the contract)
 * @example
 * ```ts
 * makeRevisionSummary({ revision: { id: 'r1', parentId: null, body: 'Hi', comment: '', isMinor: false, byteSize: 2, byteDiff: 2, author: null, createdAt } })
 * // => { id: 'r1', parentId: null, comment: '', isMinor: false, byteSize: 2, byteDiff: 2, author: null, createdAt }
 * ```
 */
export function makeRevisionSummary(input: z.infer<typeof MakeRevisionSummaryInput>) {
  const { revision } = input
  return {
    id: revision.id,
    parentId: revision.parentId,
    comment: revision.comment,
    isMinor: revision.isMinor,
    byteSize: revision.byteSize,
    byteDiff: revision.byteDiff,
    author: revision.author,
    createdAt: revision.createdAt,
  } as const
}

const MakeArticleInput = z
  .object({
    page: z
      .object({
        id: z.string().meta({ description: 'Page ID.', example: 'p1b2c3d4e5f6g7h8i9j0k1l2' }),
        namespace: z.number().meta({
          description: 'Which wiki namespace the page is in: 0 for articles, 1 for talk.',
          example: 0,
        }),
        title: z.string().meta({
          description: 'Normalized title (spaces as `_`).',
          example: 'Hono_(web_framework)',
        }),
      })
      .readonly()
      .meta({
        description: 'The page.',
        example: { id: 'p1b2c3d4e5f6g7h8i9j0k1l2', namespace: 0, title: 'Hono_(web_framework)' },
      }),
    revision: z
      .object({
        id: z.string().meta({
          description: 'Revision ID.',
          example: 'r1b2c3d4e5f6g7h8i9j0k1l2',
        }),
        parentId: z.string().nullable().meta({
          description: 'The revision this was edited from (null for the first revision).',
          example: 'r0a1b2c3d4e5f6g7h8i9j0k1',
        }),
        body: z.string().meta({
          description: 'The body (wikitext).',
          example: '== Overview ==\nHono is a small, fast web framework.',
        }),
        comment: z.string().meta({
          description: 'Edit summary.',
          example: 'Add a section about supported runtimes',
        }),
        isMinor: z.boolean().meta({ description: 'Whether it is a minor edit.', example: false }),
        byteSize: z.number().meta({ description: 'UTF-8 byte size of the body.', example: 4820 }),
        byteDiff: z.number().meta({
          description: 'Byte size change from the parent revision.',
          example: 312,
        }),
        author: z.string().nullable().meta({
          description: 'Display name of the user who saved it (null for an anonymous edit).',
          example: 'Alice',
        }),
        createdAt: z.date().meta({
          description: 'Creation time.',
          example: new Date('2026-07-28T06:00:00.000Z'),
        }),
      })
      .readonly()
      .meta({
        description: "The page's current revision.",
        example: {
          id: 'r1b2c3d4e5f6g7h8i9j0k1l2',
          parentId: null,
          body: 'Hono is a small, fast web framework.',
          comment: 'Create the page',
          isMinor: false,
          byteSize: 36,
          byteDiff: 36,
          author: 'Alice',
          createdAt: new Date('2026-07-28T06:00:00.000Z'),
        },
      }),
    existingKeys: z
      .array(z.string())
      .readonly()
      .meta({
        description: 'Keys (`namespace:title`) of the linked pages that exist.',
        example: ['0:Web_framework'],
      }),
  })
  .readonly()
  .meta({
    description: 'Input for building an article',
    example: {
      page: { id: 'p1b2c3d4e5f6g7h8i9j0k1l2', namespace: 0, title: 'Hono_(web_framework)' },
      revision: {
        id: 'r1b2c3d4e5f6g7h8i9j0k1l2',
        parentId: null,
        body: 'Hono is a [[Web framework]].',
        comment: 'Create the page',
        isMinor: false,
        byteSize: 28,
        byteDiff: 28,
        author: 'Alice',
        createdAt: new Date('2026-07-28T06:00:00.000Z'),
      },
      existingKeys: ['0:Web_framework'],
    },
  })

/**
 * Build the article a reader sees: the current body parsed into blocks, internal links marked as
 * existing or not (blue / red link), and the categories the body names.
 *
 * @param input.page - the page
 * @param input.revision - the page's current revision
 * @param input.existingKeys - keys (`namespace:title`) of the linked pages that exist
 * @returns the article (`Article` in the contract)
 * @example
 * ```ts
 * makeArticle({ page: { id: 'p1', namespace: 0, title: 'Hono' }, revision, existingKeys: ['0:Japan'] })
 * // => { id: 'p1', ns: 0, title: 'Hono', displayTitle: 'Hono', blocks, body, categories, redirectTo: null, latestRevision }
 * ```
 */
export function makeArticle(input: z.infer<typeof MakeArticleInput>) {
  const { page, revision, existingKeys } = input
  const wiki = WikitextDomain.makeWikiDocument({ body: revision.body })
  return {
    id: page.id,
    ns: page.namespace,
    title: page.title,
    displayTitle: TitleDomain.makeDisplayTitle({ namespace: page.namespace, title: page.title }),
    blocks: WikitextDomain.makeResolvedBlocks({ blocks: wiki.blocks, existingKeys }),
    body: revision.body,
    categories: wiki.categories,
    redirectTo: wiki.redirectTo,
    latestRevision: makeRevisionSummary({ revision }),
  } as const
}

const MakeRevisionViewInput = z
  .object({
    page: z
      .object({
        id: z.string().meta({ description: 'Page ID.', example: 'p1b2c3d4e5f6g7h8i9j0k1l2' }),
        namespace: z.number().meta({
          description: 'Which wiki namespace the page is in: 0 for articles, 1 for talk.',
          example: 0,
        }),
        title: z.string().meta({
          description: 'Normalized title (spaces as `_`).',
          example: 'Hono_(web_framework)',
        }),
      })
      .readonly()
      .meta({
        description: 'The page the revision belongs to.',
        example: { id: 'p1b2c3d4e5f6g7h8i9j0k1l2', namespace: 0, title: 'Hono_(web_framework)' },
      }),
    revision: z
      .object({
        id: z.string().meta({
          description: 'Revision ID.',
          example: 'r1b2c3d4e5f6g7h8i9j0k1l2',
        }),
        parentId: z.string().nullable().meta({
          description: 'The revision this was edited from (null for the first revision).',
          example: 'r0a1b2c3d4e5f6g7h8i9j0k1',
        }),
        body: z.string().meta({
          description: 'The body (wikitext).',
          example: '== Overview ==\nHono is a small, fast web framework.',
        }),
        comment: z.string().meta({
          description: 'Edit summary.',
          example: 'Add a section about supported runtimes',
        }),
        isMinor: z.boolean().meta({ description: 'Whether it is a minor edit.', example: false }),
        byteSize: z.number().meta({ description: 'UTF-8 byte size of the body.', example: 4820 }),
        byteDiff: z.number().meta({
          description: 'Byte size change from the parent revision.',
          example: 312,
        }),
        author: z.string().nullable().meta({
          description: 'Display name of the user who saved it (null for an anonymous edit).',
          example: 'Alice',
        }),
        createdAt: z.date().meta({
          description: 'Creation time.',
          example: new Date('2026-07-28T06:00:00.000Z'),
        }),
      })
      .readonly()
      .meta({
        description: 'The revision to show.',
        example: {
          id: 'r1b2c3d4e5f6g7h8i9j0k1l2',
          parentId: null,
          body: 'Hono is a small, fast web framework.',
          comment: 'Create the page',
          isMinor: false,
          byteSize: 36,
          byteDiff: 36,
          author: 'Alice',
          createdAt: new Date('2026-07-28T06:00:00.000Z'),
        },
      }),
    latestRevisionId: z.string().meta({
      description: "ID of the page's current revision.",
      example: 'r1b2c3d4e5f6g7h8i9j0k1l2',
    }),
    existingKeys: z
      .array(z.string())
      .readonly()
      .meta({
        description: 'Keys (`namespace:title`) of the linked pages that exist.',
        example: ['0:Web_framework'],
      }),
  })
  .readonly()
  .meta({
    description: 'Input for building a revision view',
    example: {
      page: { id: 'p1b2c3d4e5f6g7h8i9j0k1l2', namespace: 0, title: 'Hono_(web_framework)' },
      revision: {
        id: 'r0a1b2c3d4e5f6g7h8i9j0k1',
        parentId: null,
        body: 'Hono is small.',
        comment: 'Create the page',
        isMinor: false,
        byteSize: 14,
        byteDiff: 14,
        author: 'Alice',
        createdAt: new Date('2026-07-28T06:00:00.000Z'),
      },
      latestRevisionId: 'r1b2c3d4e5f6g7h8i9j0k1l2',
      existingKeys: [],
    },
  })

/**
 * Build one revision of a page as a reader sees it (an old version or the current one).
 *
 * @param input.page - the page the revision belongs to
 * @param input.revision - the revision to show
 * @param input.latestRevisionId - ID of the page's current revision
 * @param input.existingKeys - keys (`namespace:title`) of the linked pages that exist
 * @returns the revision (`Revision` in the contract)
 * @example
 * ```ts
 * makeRevisionView({ page, revision: oldRevision, latestRevisionId: 'r2', existingKeys: [] })
 * // => { summary, pageId: 'p1', ns: 0, title: 'Hono', displayTitle: 'Hono', blocks, body, isLatest: false }
 * ```
 */
export function makeRevisionView(input: z.infer<typeof MakeRevisionViewInput>) {
  const { page, revision, latestRevisionId, existingKeys } = input
  const wiki = WikitextDomain.makeWikiDocument({ body: revision.body })
  return {
    summary: makeRevisionSummary({ revision }),
    pageId: page.id,
    ns: page.namespace,
    title: page.title,
    displayTitle: TitleDomain.makeDisplayTitle({ namespace: page.namespace, title: page.title }),
    blocks: WikitextDomain.makeResolvedBlocks({ blocks: wiki.blocks, existingKeys }),
    body: revision.body,
    isLatest: revision.id === latestRevisionId,
  } as const
}

const MakeLinkedKeysInput = z
  .object({
    body: z.string().meta({
      description: 'The body (wikitext).',
      example: 'Hono is a [[Web framework]].',
    }),
  })
  .readonly()
  .meta({
    description: 'Input for listing the pages a body links to',
    example: { body: 'Hono is a [[Web framework]].' },
  })

/**
 * List the pages a body links to, as `{ namespace, title }` pairs ready for an existence lookup.
 *
 * @param input.body - the body (wikitext)
 * @returns the linked pages (deduplicated, titles normalized)
 * @example
 * ```ts
 * makeLinkedKeys({ body: '[[web framework]] and [[Talk:Bird]]' })
 * // => [{ namespace: 0, title: 'Web_framework' }, { namespace: 1, title: 'Bird' }]
 * ```
 */
export function makeLinkedKeys(input: z.infer<typeof MakeLinkedKeysInput>) {
  return WikitextDomain.makeWikiDocument({ body: input.body }).links
}

const MakeRevisionSizesInput = z
  .object({
    body: z.string().meta({
      description: 'The new body (wikitext).',
      example: 'Hono is a small, fast web framework.',
    }),
    parentByteSize: z.number().meta({
      description: 'Byte size of the revision this edit starts from (0 for a new page).',
      example: 14,
    }),
  })
  .readonly()
  .meta({
    description: 'Input for sizing a new revision',
    example: { body: 'Hono is a small, fast web framework.', parentByteSize: 14 },
  })

/**
 * Size a new revision the way a page history shows it: its UTF-8 byte size and the change from
 * the revision it was edited from.
 *
 * @param input.body - the new body
 * @param input.parentByteSize - byte size of the parent revision (0 for a new page)
 * @returns byteSize and byteDiff
 * @example
 * ```ts
 * makeRevisionSizes({ body: '日本', parentByteSize: 2 }) // => { byteSize: 6, byteDiff: 4 }
 * ```
 */
export function makeRevisionSizes(input: z.infer<typeof MakeRevisionSizesInput>) {
  const byteSize = new TextEncoder().encode(input.body).byteLength
  return { byteSize, byteDiff: byteSize - input.parentByteSize } as const
}
