import { createId } from '@paralleldrive/cuid2'
import { and, desc, eq, notExists, sql } from 'drizzle-orm'
import { alias } from 'drizzle-orm/sqlite-core'
import { Effect } from 'effect'
import * as z from 'zod'

import { DatabaseError } from '@/app/api/errors'
import { db } from '@/app/api/infra'
import { revisions, user } from '@/app/db'

/** A child revision, to find the revision nothing was edited from yet (the latest one). */
const children = alias(revisions, 'children')

/** A revision row with its author's display name (null for an anonymous edit). */
const revisionWithAuthor = {
  id: revisions.id,
  pageId: revisions.pageId,
  parentId: revisions.parentId,
  body: revisions.body,
  comment: revisions.comment,
  isMinor: revisions.isMinor,
  byteSize: revisions.byteSize,
  byteDiff: revisions.byteDiff,
  author: user.name,
  createdAt: revisions.createdAt,
} as const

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
 * Read one revision by its ID, body included.
 *
 * ```mermaid
 * erDiagram
 *   revisions {
 *     string id PK "revision ID (cuid2)"
 *     string pageId FK "the page (pages.id)"
 *     string parentId FK "the revision it was edited from (revisions.id; null for the first)"
 *     string body "wikitext"
 *     string comment "edit summary"
 *     boolean isMinor "minor edit flag"
 *     int byteSize "UTF-8 byte size of the body"
 *     int byteDiff "change from the parent revision"
 *     datetime createdAt "creation time"
 *   }
 *   revisions ||--o{ revisions : "parent of"
 *   revisions }o--o| user : "saved by"
 *   user {
 *     string id PK "user ID"
 *     string name "display name, shown as the author"
 *   }
 * ```
 *
 * ```sql
 * SELECT revisions.*, user.name AS author FROM revisions
 * LEFT JOIN user ON user.id = revisions.userId
 * WHERE revisions.id = ? LIMIT 1
 * ```
 *
 * @param input.revisionId - revision ID
 * @returns an Effect of the revision row, or `undefined` when there is none
 * @throws DatabaseError when the query to D1 fails (→ 503)
 */
export function readRevision(input: z.infer<typeof ReadRevisionInput>) {
  return Effect.tryPromise({
    try: () =>
      db
        .select(revisionWithAuthor)
        .from(revisions)
        .leftJoin(user, eq(user.id, revisions.userId))
        .where(eq(revisions.id, input.revisionId))
        .get(),
    catch: (cause) => new DatabaseError({ cause }),
  })
}

const ReadLatestRevisionInput = z
  .object({
    pageId: z.string().meta({ description: 'Page ID.', example: 'p1b2c3d4e5f6g7h8i9j0k1l2' }),
  })
  .readonly()
  .meta({
    description: "Input for reading a page's current revision",
    example: { pageId: 'p1b2c3d4e5f6g7h8i9j0k1l2' },
  })

/**
 * Read a page's current revision: the one no revision was edited from yet. createRevision only
 * appends to the current revision, so a page's history is a single chain and exactly one
 * revision has no child. Unlike ordering by createdAt, this holds for edits saved in the same
 * millisecond.
 *
 * ```mermaid
 * erDiagram
 *   revisions {
 *     string id PK "revision ID (cuid2)"
 *     string pageId FK "the page (pages.id)"
 *     string parentId FK "the revision it was edited from (revisions.id; null for the first)"
 *     string body "wikitext"
 *     string comment "edit summary"
 *     boolean isMinor "minor edit flag"
 *     int byteSize "UTF-8 byte size of the body"
 *     int byteDiff "change from the parent revision"
 *     datetime createdAt "creation time"
 *   }
 *   revisions ||--o{ revisions : "parent of"
 *   revisions }o--o| user : "saved by"
 *   user {
 *     string id PK "user ID"
 *     string name "display name, shown as the author"
 *   }
 * ```
 *
 * ```sql
 * SELECT revisions.*, user.name AS author FROM revisions
 * LEFT JOIN user ON user.id = revisions.userId
 * WHERE pageId = ?
 *   AND NOT EXISTS (SELECT 1 FROM revisions AS children WHERE children.parentId = revisions.id)
 * LIMIT 1
 * ```
 *
 * @param input.pageId - page ID
 * @returns an Effect of the revision row, or `undefined` when the page has none
 * @throws DatabaseError when the query to D1 fails (→ 503)
 */
export function readLatestRevision(input: z.infer<typeof ReadLatestRevisionInput>) {
  return Effect.tryPromise({
    try: () =>
      db
        .select(revisionWithAuthor)
        .from(revisions)
        .leftJoin(user, eq(user.id, revisions.userId))
        .where(
          and(
            eq(revisions.pageId, input.pageId),
            notExists(
              db
                .select({ id: children.id })
                .from(children)
                .where(eq(children.parentId, revisions.id)),
            ),
          ),
        )
        .get(),
    catch: (cause) => new DatabaseError({ cause }),
  })
}

const ReadRevisionSummariesInput = z
  .object({
    pageId: z.string().meta({ description: 'Page ID.', example: 'p1b2c3d4e5f6g7h8i9j0k1l2' }),
    limit: z.number().meta({ description: 'Maximum number of rows to read.', example: 50 }),
    offset: z.number().meta({ description: 'Number of rows to skip.', example: 0 }),
  })
  .readonly()
  .meta({
    description: "Input for reading a page's history",
    example: { pageId: 'p1b2c3d4e5f6g7h8i9j0k1l2', limit: 50, offset: 0 },
  })

/**
 * Read one page of a page's history, newest first, without the bodies.
 *
 * ```mermaid
 * erDiagram
 *   revisions {
 *     string id PK "revision ID (cuid2)"
 *     string pageId FK "the page (pages.id)"
 *     string parentId FK "the revision it was edited from (revisions.id; null for the first)"
 *     string body "wikitext"
 *     string comment "edit summary"
 *     boolean isMinor "minor edit flag"
 *     int byteSize "UTF-8 byte size of the body"
 *     int byteDiff "change from the parent revision"
 *     datetime createdAt "creation time"
 *   }
 *   revisions ||--o{ revisions : "parent of"
 *   revisions }o--o| user : "saved by"
 *   user {
 *     string id PK "user ID"
 *     string name "display name, shown as the author"
 *   }
 * ```
 *
 * ```sql
 * SELECT id, parentId, comment, isMinor, byteSize, byteDiff, user.name AS author, createdAt
 * FROM revisions LEFT JOIN user ON user.id = revisions.userId
 * WHERE pageId = ?
 * ORDER BY revisions.rowid DESC
 * LIMIT ? OFFSET ?
 * ```
 *
 * @param input.pageId - page ID
 * @param input.limit - maximum number of rows
 * @param input.offset - number of rows to skip
 * @returns an Effect of the revision rows without `body`
 * @throws DatabaseError when the query to D1 fails (→ 503)
 */
export function readRevisionSummaries(input: z.infer<typeof ReadRevisionSummariesInput>) {
  const { pageId, limit, offset } = input
  return Effect.tryPromise({
    try: () =>
      db
        .select({
          id: revisions.id,
          parentId: revisions.parentId,
          comment: revisions.comment,
          isMinor: revisions.isMinor,
          byteSize: revisions.byteSize,
          byteDiff: revisions.byteDiff,
          author: user.name,
          createdAt: revisions.createdAt,
        })
        .from(revisions)
        .leftJoin(user, eq(user.id, revisions.userId))
        .where(eq(revisions.pageId, pageId))
        // Insertion order is the chain order: a revision can only be inserted after its parent
        // (createRevision checks the parent exists). The clock is not: two saves in the same
        // millisecond, or Workers whose clocks differ, would put createdAt out of order.
        .orderBy(desc(sql`${revisions}.rowid`))
        .limit(limit)
        .offset(offset),
    catch: (cause) => new DatabaseError({ cause }),
  })
}

const CreateRevisionInput = z
  .object({
    pageId: z.string().meta({ description: 'Page ID.', example: 'p1b2c3d4e5f6g7h8i9j0k1l2' }),
    baseRevisionId: z.string().meta({
      description: 'The revision the edit started from; it must still be the current one.',
      example: 'r0a1b2c3d4e5f6g7h8i9j0k1',
    }),
    userId: z.string().nullable().meta({
      description: 'The signed-in user saving it (null for an anonymous edit).',
      example: 'u1b2c3d4e5f6g7h8i9j0k1l2',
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
    byteSize: z.number().meta({ description: 'UTF-8 byte size of the body.', example: 36 }),
    byteDiff: z.number().meta({
      description: 'Byte size change from the base revision.',
      example: 22,
    }),
  })
  .readonly()
  .meta({
    description: 'Input for appending a revision',
    example: {
      pageId: 'p1b2c3d4e5f6g7h8i9j0k1l2',
      baseRevisionId: 'r0a1b2c3d4e5f6g7h8i9j0k1',
      userId: 'u1b2c3d4e5f6g7h8i9j0k1l2',
      body: 'Hono is a small, fast web framework.',
      comment: 'Expand the lead',
      isMinor: false,
      byteSize: 36,
      byteDiff: 22,
    },
  })

/**
 * Append a revision to a page, but only if the base revision is still the page's current one.
 *
 * The check and the write are one statement, so two editors saving from the same base cannot
 * both succeed: D1 runs writes one at a time, and the second insert finds that the base now has
 * a child and inserts nothing. That keeps the history a single chain (see readLatestRevision).
 *
 * ```mermaid
 * erDiagram
 *   revisions {
 *     string id PK "revision ID (cuid2)"
 *     string pageId FK "the page (pages.id)"
 *     string parentId FK "the revision it was edited from (revisions.id; null for the first)"
 *     string body "wikitext"
 *     string comment "edit summary"
 *     boolean isMinor "minor edit flag"
 *     int byteSize "UTF-8 byte size of the body"
 *     int byteDiff "change from the parent revision"
 *     datetime createdAt "creation time"
 *   }
 *   revisions ||--o{ revisions : "parent of"
 * ```
 *
 * ```sql
 * INSERT INTO revisions (id, pageId, parentId, userId, body, comment, isMinor, byteSize, byteDiff, createdAt)
 * SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
 * WHERE EXISTS (SELECT 1 FROM revisions WHERE id = :base AND pageId = :page)
 *   AND NOT EXISTS (SELECT 1 FROM revisions WHERE parentId = :base)
 * RETURNING *
 * ```
 *
 * @param input.pageId - page ID
 * @param input.baseRevisionId - the revision the edit started from
 * @param input.userId - the signed-in user saving it (null when anonymous)
 * @param input.body - the new body
 * @param input.comment - edit summary
 * @param input.isMinor - whether it is a minor edit
 * @param input.byteSize - UTF-8 byte size of the body
 * @param input.byteDiff - byte size change from the base revision
 * @returns an Effect of the new revision row, or `undefined` when the base is no longer current
 * @throws DatabaseError when the query to D1 fails (→ 503)
 */
export function createRevision(input: z.infer<typeof CreateRevisionInput>) {
  const id = createId()
  // The same text format the generated `utcDateTime` column writes, so ordering by createdAt holds.
  const createdAt = new Date().toISOString().replace('Z', '+00:00')
  return Effect.gen(function* () {
    const rows = yield* Effect.tryPromise({
      try: () =>
        db.all<{
          id: string
          pageId: string
          parentId: string | null
          body: string
          comment: string
          isMinor: number
          byteSize: number
          byteDiff: number
          createdAt: string
        }>(sql`
        INSERT INTO ${revisions}
          (id, pageId, parentId, userId, body, comment, isMinor, byteSize, byteDiff, createdAt)
        SELECT ${id}, ${input.pageId}, ${input.baseRevisionId}, ${input.userId}, ${input.body}, ${input.comment},
          ${input.isMinor ? 1 : 0}, ${input.byteSize}, ${input.byteDiff}, ${createdAt}
        WHERE EXISTS (
            SELECT 1 FROM ${revisions}
            WHERE id = ${input.baseRevisionId} AND pageId = ${input.pageId}
          )
          AND NOT EXISTS (SELECT 1 FROM ${revisions} WHERE parentId = ${input.baseRevisionId})
        RETURNING *
      `),
      catch: (cause) => new DatabaseError({ cause }),
    })
    const row = rows[0]
    if (row === undefined) {
      return undefined
    }
    return {
      id: row.id,
      pageId: row.pageId,
      parentId: row.parentId,
      body: row.body,
      comment: row.comment,
      isMinor: row.isMinor === 1,
      byteSize: row.byteSize,
      byteDiff: row.byteDiff,
      createdAt: new Date(row.createdAt),
    } as const
  })
}
