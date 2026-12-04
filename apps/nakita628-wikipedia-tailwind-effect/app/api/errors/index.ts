import { Data } from 'effect'

/**
 * Failures carried in Effect's error channel.
 *
 * Services and usecases fail with these; each handler maps them to an HTTP status with `Match.tag`
 * and answers with an RFC 9457 problem document (`application/problem+json`).
 *
 * What belongs here:
 * - **Expected failures** (they happen even when the code is right) get a name: a D1 outage
 *   (created in a service's `Effect.tryPromise` catch) or a broken business rule (created in a usecase).
 * - **Unexpected failures** (bugs, misconfiguration) get no name: they reach `app.onError`, which
 *   logs them and answers 500. Naming them would tell the client that waiting fixes them.
 *
 * ```mermaid
 * flowchart LR
 *   S[service] -->|DatabaseError / UniqueConstraintError| U[usecase]
 *   U -->|business errors| H[handler]
 *   H -->|Match.tag| R[problem document]
 * ```
 */

/**
 * A query to D1 (through drizzle) failed. Created in a service's `Effect.tryPromise` catch.
 *
 * The handler always answers 503 Service Unavailable; `cause` goes to the log, never to the response.
 */
export class DatabaseError extends Data.TaggedError('DatabaseError')<{
  /** The exception drizzle / D1 threw. */
  readonly cause: unknown
}> {}

/**
 * An insert broke a UNIQUE constraint (D1 message `UNIQUE constraint failed`): another request
 * created the same page (`pages(namespace, title)`) between our check and our write.
 *
 * It states a database fact only; the usecase turns it into a ConflictError.
 */
export class UniqueConstraintError extends Data.TaggedError('UniqueConstraintError')<{
  /** The exception drizzle / D1 threw. */
  readonly cause: unknown
}> {}

/**
 * The page or revision a request names does not exist. The handler answers 404 Not Found.
 */
export class NotFoundError extends Data.TaggedError('NotFoundError')<{
  /** Message shown to the client (the problem document's `detail`). */
  readonly message: string
}> {}

/**
 * The request conflicts with the current state: the page already exists (create), or someone saved
 * a newer revision after the editor loaded the page (edit). The handler answers 409 Conflict.
 */
export class ConflictError extends Data.TaggedError('ConflictError')<{
  /** Message shown to the client (the problem document's `detail`). */
  readonly message: string
}> {}

/**
 * The title is well-formed but names nothing this wiki can hold: it is empty after normalization
 * (`Talk:`) or its namespace is not one the wiki handles. The handler answers 422 with the
 * field error on `title`, the same shape as a contract validation failure.
 */
export class InvalidTitleError extends Data.TaggedError('InvalidTitleError')<{
  /** Message shown to the client (the field error's `message`). */
  readonly message: string
}> {}
