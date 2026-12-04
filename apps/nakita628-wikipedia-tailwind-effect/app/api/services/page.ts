import { createId } from '@paralleldrive/cuid2'
import { and, desc, eq, max, sql } from 'drizzle-orm'
import { Effect } from 'effect'
import * as z from 'zod'

import { DatabaseError, UniqueConstraintError } from '@/app/api/errors'
import { db } from '@/app/api/infra'
import { pages, revisions } from '@/app/db'

const ReadPageInput = z
  .object({
    pageId: z.string().meta({ description: 'Page ID.', example: 'p1b2c3d4e5f6g7h8i9j0k1l2' }),
  })
  .readonly()
  .meta({
    description: 'Input for reading a page',
    example: { pageId: 'p1b2c3d4e5f6g7h8i9j0k1l2' },
  })

/**
 * Read one page by its ID.
 *
 * ```mermaid
 * erDiagram
 *   pages {
 *     string id PK "page ID (cuid2)"
 *     int namespace "wiki namespace (0 = article, 1 = talk)"
 *     string title "normalized title, unique per namespace"
 *     datetime createdAt "creation time"
 *   }
 * ```
 *
 * ```sql
 * SELECT id, namespace, title, createdAt FROM pages WHERE id = ? LIMIT 1
 * ```
 *
 * @param input.pageId - page ID
 * @returns an Effect of the page row, or `undefined` when there is none
 * @throws DatabaseError when the query to D1 fails (→ 503)
 */
export function readPage(input: z.infer<typeof ReadPageInput>) {
  return Effect.tryPromise({
    try: () =>
      db
        .select({ id: pages.id, namespace: pages.namespace, title: pages.title })
        .from(pages)
        .where(eq(pages.id, input.pageId))
        .get(),
    catch: (cause) => new DatabaseError({ cause }),
  })
}

const ReadPageByKeyInput = z
  .object({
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
    description: 'Input for reading a page by its key',
    example: { namespace: 0, title: 'Hono_(web_framework)' },
  })

/**
 * Read one page by its key, the unique `(namespace, title)` pair.
 *
 * ```mermaid
 * erDiagram
 *   pages {
 *     string id PK "page ID (cuid2)"
 *     int namespace "wiki namespace (0 = article, 1 = talk)"
 *     string title "normalized title, unique per namespace"
 *     datetime createdAt "creation time"
 *   }
 * ```
 *
 * ```sql
 * SELECT id, namespace, title FROM pages WHERE namespace = ? AND title = ? LIMIT 1
 * ```
 *
 * @param input.namespace - namespace
 * @param input.title - normalized title
 * @returns an Effect of the page row, or `undefined` when there is none
 * @throws DatabaseError when the query to D1 fails (→ 503)
 */
export function readPageByKey(input: z.infer<typeof ReadPageByKeyInput>) {
  return Effect.tryPromise({
    try: () =>
      db
        .select({ id: pages.id, namespace: pages.namespace, title: pages.title })
        .from(pages)
        .where(and(eq(pages.namespace, input.namespace), eq(pages.title, input.title)))
        .get(),
    catch: (cause) => new DatabaseError({ cause }),
  })
}

const ReadPageSummariesInput = z
  .object({
    namespace: z.number().optional().meta({
      description: 'Only pages in this namespace; all namespaces when omitted.',
      example: 0,
    }),
    limit: z.number().meta({ description: 'Maximum number of rows to read.', example: 50 }),
    offset: z.number().meta({ description: 'Number of rows to skip.', example: 0 }),
  })
  .readonly()
  .meta({
    description: 'Input for reading the page index',
    example: { namespace: 0, limit: 50, offset: 0 },
  })

/**
 * Read one page of the page index, most recently edited first. The edit time of a page is the
 * creation time of its newest revision.
 *
 * ```mermaid
 * erDiagram
 *   pages ||--|{ revisions : "has"
 *   pages {
 *     string id PK "page ID (cuid2)"
 *     int namespace "wiki namespace (0 = article, 1 = talk)"
 *     string title "normalized title, unique per namespace"
 *     datetime createdAt "creation time"
 *   }
 *   revisions {
 *     string id PK "revision ID (cuid2)"
 *     string pageId FK "the page (pages.id)"
 *     string parentId FK "the revision it was edited from (null for the first)"
 *     string body "wikitext"
 *     datetime createdAt "creation time"
 *   }
 * ```
 *
 * ```sql
 * SELECT pages.id, pages.namespace, pages.title, max(revisions.createdAt) AS updatedAt
 * FROM pages INNER JOIN revisions ON revisions.pageId = pages.id
 * WHERE pages.namespace = ?  -- only when a namespace is given
 * GROUP BY pages.id
 * ORDER BY updatedAt DESC, pages.id DESC
 * LIMIT ? OFFSET ?
 * ```
 *
 * @param input.namespace - only pages in this namespace (all when omitted)
 * @param input.limit - maximum number of rows
 * @param input.offset - number of rows to skip
 * @returns an Effect of the rows (`id`, `namespace`, `title`, `updatedAt`)
 * @throws DatabaseError when the query to D1 fails (→ 503)
 */
export function readPageSummaries(input: z.infer<typeof ReadPageSummariesInput>) {
  const { namespace, limit, offset } = input
  const updatedAt = max(revisions.createdAt)
  return Effect.tryPromise({
    try: () =>
      db
        .select({
          id: pages.id,
          namespace: pages.namespace,
          title: pages.title,
          updatedAt,
        })
        .from(pages)
        .innerJoin(revisions, eq(revisions.pageId, pages.id))
        .where(namespace === undefined ? undefined : eq(pages.namespace, namespace))
        .groupBy(pages.id)
        .orderBy(desc(updatedAt), desc(pages.id))
        .limit(limit)
        .offset(offset),
    catch: (cause) => new DatabaseError({ cause }),
  })
}

const ReadExistingKeysInput = z
  .object({
    keys: z
      .array(
        z
          .object({
            namespace: z.number().meta({
              description: 'Which wiki namespace the page is in: 0 for articles, 1 for talk.',
              example: 0,
            }),
            title: z.string().meta({
              description: 'Normalized title (spaces as `_`).',
              example: 'Web_framework',
            }),
          })
          .readonly(),
      )
      .readonly()
      .meta({ description: 'The pages to look for.' }),
  })
  .readonly()
  .meta({
    description: 'Input for checking which linked pages exist',
    example: { keys: [{ namespace: 0, title: 'Web_framework' }] },
  })

/**
 * Check which of the given pages exist, for coloring internal links (blue / red).
 * Asks D1 nothing when there are no keys.
 *
 * The keys go in as one JSON parameter that `json_each` unpacks, so the query has one bound
 * variable however many links a body has. Binding two variables per key would hit D1's limit of
 * 100 variables per query at 51 links.
 *
 * ```mermaid
 * erDiagram
 *   pages {
 *     string id PK "page ID (cuid2)"
 *     int namespace "wiki namespace (0 = article, 1 = talk)"
 *     string title "normalized title, unique per namespace"
 *     datetime createdAt "creation time"
 *   }
 * ```
 *
 * ```sql
 * SELECT namespace, title FROM pages
 * WHERE (namespace, title) IN (
 *   SELECT value ->> '$.namespace', value ->> '$.title' FROM json_each(?)
 * )
 * ```
 *
 * @param input.keys - the pages to look for
 * @returns an Effect of the keys (`namespace:title`) of the pages that exist
 * @throws DatabaseError when the query to D1 fails (→ 503)
 */
export function readExistingKeys(input: z.infer<typeof ReadExistingKeysInput>) {
  const { keys } = input
  if (keys.length === 0) {
    return Effect.succeed([])
  }
  return Effect.gen(function* () {
    const rows = yield* Effect.tryPromise({
      try: () =>
        db
          .select({ namespace: pages.namespace, title: pages.title })
          .from(pages)
          .where(
            sql`(${pages.namespace}, ${pages.title}) IN (
              SELECT value ->> '$.namespace', value ->> '$.title' FROM json_each(${JSON.stringify(keys)})
            )`,
          ),
      catch: (cause) => new DatabaseError({ cause }),
    })
    return rows.map((row) => `${row.namespace}:${row.title}`)
  })
}

const CreatePageInput = z
  .object({
    namespace: z.number().meta({
      description: 'Which wiki namespace the page is in: 0 for articles, 1 for talk.',
      example: 0,
    }),
    title: z.string().meta({
      description: 'Normalized title (spaces as `_`).',
      example: 'Hono_(web_framework)',
    }),
    body: z.string().meta({
      description: 'Body of the first revision (wikitext).',
      example: 'Hono is a small, fast web framework.',
    }),
    comment: z.string().meta({ description: 'Edit summary.', example: 'Create the page' }),
    isMinor: z.boolean().meta({ description: 'Whether it is a minor edit.', example: false }),
    byteSize: z.number().meta({ description: 'UTF-8 byte size of the body.', example: 36 }),
    userId: z.string().nullable().meta({
      description: 'The signed-in user creating it (null for an anonymous edit).',
      example: 'u1b2c3d4e5f6g7h8i9j0k1l2',
    }),
  })
  .readonly()
  .meta({
    description: 'Input for creating a page with its first revision',
    example: {
      namespace: 0,
      title: 'Hono_(web_framework)',
      body: 'Hono is a small, fast web framework.',
      comment: 'Create the page',
      isMinor: false,
      byteSize: 36,
      userId: 'u1b2c3d4e5f6g7h8i9j0k1l2',
    },
  })

/**
 * Create a page and its first revision in one D1 batch (one transaction): either both rows are
 * written or neither is. The first revision's byteDiff is its whole size.
 *
 * ```mermaid
 * erDiagram
 *   pages ||--|{ revisions : "has"
 *   pages {
 *     string id PK "page ID (cuid2)"
 *     int namespace "wiki namespace (0 = article, 1 = talk)"
 *     string title "normalized title, unique per namespace"
 *     datetime createdAt "creation time"
 *   }
 *   revisions {
 *     string id PK "revision ID (cuid2)"
 *     string pageId FK "the page (pages.id)"
 *     string parentId FK "the revision it was edited from (null for the first)"
 *     string body "wikitext"
 *     datetime createdAt "creation time"
 *   }
 * ```
 *
 * ```sql
 * INSERT INTO pages (id, namespace, title, createdAt) VALUES (?, ?, ?, ?);
 * INSERT INTO revisions (id, pageId, parentId, userId, body, comment, isMinor, byteSize, byteDiff, createdAt)
 * VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, ?) RETURNING *;
 * ```
 *
 * @param input.namespace - namespace
 * @param input.title - normalized title
 * @param input.body - body of the first revision
 * @param input.comment - edit summary
 * @param input.isMinor - whether it is a minor edit
 * @param input.byteSize - UTF-8 byte size of the body
 * @param input.userId - the signed-in user creating it (null when anonymous)
 * @returns an Effect of the page row and the revision row
 * @throws UniqueConstraintError when another request created the same page first (→ 409)
 * @throws DatabaseError when the batch fails for any other reason (→ 503)
 */
export function createPage(input: z.infer<typeof CreatePageInput>) {
  const pageId = createId()
  return Effect.gen(function* () {
    const [pageRows, revisionRows] = yield* Effect.tryPromise({
      try: () =>
        db.batch([
          db
            .insert(pages)
            .values({ id: pageId, namespace: input.namespace, title: input.title })
            .returning({ id: pages.id, namespace: pages.namespace, title: pages.title }),
          db
            .insert(revisions)
            .values({
              pageId,
              parentId: null,
              userId: input.userId,
              body: input.body,
              comment: input.comment,
              isMinor: input.isMinor,
              byteSize: input.byteSize,
              byteDiff: input.byteSize,
            })
            .returning(),
        ]),
      catch: (cause) =>
        String(cause).includes('UNIQUE constraint failed')
          ? new UniqueConstraintError({ cause })
          : new DatabaseError({ cause }),
    })
    return { page: pageRows[0], revision: revisionRows[0] } as const
  })
}
