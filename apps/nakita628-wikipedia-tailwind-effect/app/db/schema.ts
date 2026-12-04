import {
  customType,
  foreignKey,
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core'
import { defineRelations } from 'drizzle-orm'
import { createId } from '@paralleldrive/cuid2'

const utcDateTime = customType<{ data: Date; driverData: string | number }>({
  dataType: () => 'datetime',
  toDriver: (value) => value.toISOString().replace('Z', '+00:00'),
  fromDriver: (value) => {
    if (typeof value === 'number' || /^-?\d+$/u.test(value)) return new Date(Number(value))
    const iso = value.replace(' ', 'T').replace(/ (?=[+-]\d\d:?\d\d$)/u, '')
    return new Date(/T[\d:.]+$/u.test(iso) ? `${iso}Z` : iso)
  },
})

const utcNow = (() => {
  let now: Date | undefined
  return () => {
    if (now === undefined) {
      now = new Date()
      queueMicrotask(() => {
        now = undefined
      })
    }
    return now
  }
})()

/** A user account. Better Auth owns this table and its shape (https://better-auth.com/docs/concepts/database). */
export const user = sqliteTable(
  'user',
  {
    /** User ID (issued by Better Auth) */
    id: text('id').notNull(),
    /** Display name, shown as the author of an edit */
    name: text('name').notNull(),
    /** Email address used to sign in */
    email: text('email').notNull(),
    /** Whether the email address has been verified */
    emailVerified: integer('emailVerified', { mode: 'boolean' }).notNull().default(false),
    /** Avatar image URL */
    image: text('image'),
    /** Creation time */
    createdAt: utcDateTime('createdAt').notNull(),
    /** Last update time */
    updatedAt: utcDateTime('updatedAt').notNull(),
  },
  (table) => [primaryKey({ columns: [table.id] }), uniqueIndex('user_email_key').on(table.email)],
)

/** A signed-in session. Its token is what the session cookie carries (Better Auth). */
export const session = sqliteTable(
  'session',
  {
    /** Session ID */
    id: text('id').notNull(),
    /** Expiry time */
    expiresAt: utcDateTime('expiresAt').notNull(),
    /** Session token */
    token: text('token').notNull(),
    /** Creation time */
    createdAt: utcDateTime('createdAt').notNull(),
    /** Last update time */
    updatedAt: utcDateTime('updatedAt').notNull(),
    /** IP address the session was created from */
    ipAddress: text('ipAddress'),
    /** User-Agent the session was created from */
    userAgent: text('userAgent'),
    /** The user signed in */
    userId: text('userId').notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.id] }),
    uniqueIndex('session_token_key').on(table.token),
    index('session_userId_idx').on(table.userId),
    foreignKey({ name: 'session_userId_fkey', columns: [table.userId], foreignColumns: [user.id] })
      .onDelete('cascade')
      .onUpdate('cascade'),
  ],
)

/** A way to sign in: the email and password hash, or an external provider (Better Auth). */
export const account = sqliteTable(
  'account',
  {
    /** Account row ID */
    id: text('id').notNull(),
    /** The ID the provider gives the account (the user ID for email and password) */
    accountId: text('accountId').notNull(),
    /** The provider (`credential` for email and password) */
    providerId: text('providerId').notNull(),
    /** The user this account signs in as */
    userId: text('userId').notNull(),
    /** Provider access token */
    accessToken: text('accessToken'),
    /** Provider refresh token */
    refreshToken: text('refreshToken'),
    /** Provider ID token */
    idToken: text('idToken'),
    /** Access token expiry */
    accessTokenExpiresAt: utcDateTime('accessTokenExpiresAt'),
    /** Refresh token expiry */
    refreshTokenExpiresAt: utcDateTime('refreshTokenExpiresAt'),
    /** Granted scope */
    scope: text('scope'),
    /** Password hash (email and password only) */
    password: text('password'),
    /** Creation time */
    createdAt: utcDateTime('createdAt').notNull(),
    /** Last update time */
    updatedAt: utcDateTime('updatedAt').notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.id] }),
    index('account_userId_idx').on(table.userId),
    foreignKey({ name: 'account_userId_fkey', columns: [table.userId], foreignColumns: [user.id] })
      .onDelete('cascade')
      .onUpdate('cascade'),
  ],
)

/** A pending verification, such as an email confirmation or a password reset (Better Auth). */
export const verification = sqliteTable(
  'verification',
  {
    /** Verification ID */
    id: text('id').notNull(),
    /** What is being verified (for example an email address) */
    identifier: text('identifier').notNull(),
    /** The value to check against */
    value: text('value').notNull(),
    /** Expiry time */
    expiresAt: utcDateTime('expiresAt').notNull(),
    /** Creation time */
    createdAt: utcDateTime('createdAt'),
    /** Last update time */
    updatedAt: utcDateTime('updatedAt'),
  },
  (table) => [
    primaryKey({ columns: [table.id] }),
    index('verification_identifier_idx').on(table.identifier),
  ],
)

/** A wiki page: one title in one namespace. Its content lives in its revisions. */
export const pages = sqliteTable(
  'pages',
  {
    /** Page ID (server-issued cuid2) */
    id: text('id')
      .notNull()
      .$defaultFn(() => createId()),
    /** Namespace (0 = article, 1 = talk, ...) */
    namespace: integer('namespace').notNull(),
    /** Normalized title (spaces stored as `_`, first character capitalized) */
    title: text('title').notNull(),
    /** Creation time */
    createdAt: utcDateTime('createdAt').notNull().$defaultFn(utcNow),
  },
  (table) => [
    primaryKey({ columns: [table.id] }),
    uniqueIndex('pages_namespace_title_key').on(table.namespace, table.title),
  ],
)

/** One saved version of a page body. Revisions are append-only; the newest is the current text. */
export const revisions = sqliteTable(
  'revisions',
  {
    /** Revision ID (server-issued cuid2) */
    id: text('id')
      .notNull()
      .$defaultFn(() => createId()),
    /** The page this revision belongs to */
    pageId: text('pageId').notNull(),
    /** The revision this one was edited from (null for the first revision) */
    parentId: text('parentId'),
    /** The signed-in user who saved it (null for an anonymous edit) */
    userId: text('userId'),
    /** Body (wikitext) */
    body: text('body').notNull(),
    /** Edit summary */
    comment: text('comment').notNull().default(''),
    /** Whether the editor marked it as a minor edit */
    isMinor: integer('isMinor', { mode: 'boolean' }).notNull().default(false),
    /** UTF-8 byte size of the body */
    byteSize: integer('byteSize').notNull(),
    /** Byte size change from the parent revision */
    byteDiff: integer('byteDiff').notNull().default(0),
    /** Creation time */
    createdAt: utcDateTime('createdAt').notNull().$defaultFn(utcNow),
  },
  (table) => [
    primaryKey({ columns: [table.id] }),
    index('revisions_pageId_createdAt_id_idx').on(table.pageId, table.createdAt, table.id),
    index('revisions_parentId_idx').on(table.parentId),
    index('revisions_userId_idx').on(table.userId),
    foreignKey({
      name: 'revisions_pageId_fkey',
      columns: [table.pageId],
      foreignColumns: [pages.id],
    })
      .onDelete('cascade')
      .onUpdate('cascade'),
    foreignKey({
      name: 'revisions_userId_fkey',
      columns: [table.userId],
      foreignColumns: [user.id],
    })
      .onDelete('set null')
      .onUpdate('cascade'),
    foreignKey({
      name: 'revisions_parentId_fkey',
      columns: [table.parentId],
      foreignColumns: [table.id],
    })
      .onDelete('set null')
      .onUpdate('cascade'),
  ],
)

export const relations = defineRelations(
  { user, session, account, verification, pages, revisions },
  (r) => ({
    user: { sessions: r.many.session(), accounts: r.many.account(), revisions: r.many.revisions() },
    session: { user: r.one.user({ from: r.session.userId, to: r.user.id, optional: false }) },
    account: { user: r.one.user({ from: r.account.userId, to: r.user.id, optional: false }) },
    pages: { revisions: r.many.revisions() },
    revisions: {
      page: r.one.pages({ from: r.revisions.pageId, to: r.pages.id, optional: false }),
      user: r.one.user({ from: r.revisions.userId, to: r.user.id }),
      parent: r.one.revisions({
        from: r.revisions.parentId,
        to: r.revisions.id,
        alias: 'RevisionParent',
      }),
      children: r.many.revisions({ alias: 'RevisionParent' }),
    },
  }),
)
