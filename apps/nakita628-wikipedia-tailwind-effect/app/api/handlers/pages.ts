import type { RouteHandler } from '@hono/zod-openapi'
import { Effect, Match } from 'effect'

import type {
  getPagesIdRevisionsRoute,
  getPagesIdRoute,
  getPagesLookupRoute,
  getPagesRoute,
  postPagesRoute,
  putPagesIdRoute,
} from '@/app/api/routes'
import { ArticleSchema, PageSummaryListSchema, RevisionSummaryListSchema } from '@/app/api/routes'
import * as PageUseCase from '@/app/api/usecases'
import * as RevisionUseCase from '@/app/api/usecases'
import type { Env } from '@/app/lib/auth'

/**
 * `GET /pages` handler. Answers one page of the page index, most recently edited first.
 *
 * Errors: DatabaseError → 503. Errors are RFC 9457 problem documents (`application/problem+json`).
 *
 * ```mermaid
 * sequenceDiagram
 *   participant C as Client
 *   participant H as Handler
 *   participant U as UseCase
 *   C->>H: GET /pages?ns=&page=&rows=
 *   H->>U: readPages
 *   alt success
 *     U-->>H: value
 *     H-->>C: 200 PageSummaryList
 *   else D1 fails
 *     U-->>H: DatabaseError
 *     Note over H: log the cause
 *     H-->>C: 503 Service Unavailable
 *   end
 *   Note over H: The success body is parsed with its contract schema. A response that drifts<br/>from the contract throws, and app.onError answers 500
 * ```
 */
export const getPagesRouteHandler: RouteHandler<typeof getPagesRoute, Env> = (c) => {
  const data = c.req.valid('query')
  return Effect.runPromise(
    Effect.matchEffect(
      PageUseCase.readPages({
        ...(data.ns === undefined ? {} : { namespace: data.ns }),
        page: data.page,
        rows: data.rows,
      }),
      {
        onSuccess: (value) => Effect.succeed(c.json(PageSummaryListSchema.parse(value), 200)),
        onFailure: (error) =>
          Match.value(error).pipe(
            Match.tag('DatabaseError', (error) =>
              Effect.logError('database error', error.cause).pipe(
                Effect.as(
                  c.json(
                    {
                      type: '/problems/service-unavailable',
                      title: 'Service Unavailable',
                      status: 503,
                      detail: 'The service is temporarily unavailable. Please retry.',
                      instance: c.req.path,
                    } as const,
                    503,
                    { 'Content-Type': 'application/problem+json' },
                  ),
                ),
              ),
            ),
            Match.exhaustive,
          ),
      },
    ),
  )
}

/**
 * `POST /pages` handler. Creates a page with its first revision and answers the new article.
 *
 * Errors: ConflictError → 409 / InvalidTitleError → 422 / DatabaseError → 503. Errors are RFC 9457 problem documents (`application/problem+json`).
 *
 * ```mermaid
 * sequenceDiagram
 *   participant C as Client
 *   participant H as Handler
 *   participant U as UseCase
 *   C->>H: POST /pages
 *   H->>U: createArticle (user = c.var.session?.user)
 *   alt success
 *     U-->>H: value
 *     H-->>C: 201 Article
 *   else the title is taken
 *     U-->>H: ConflictError
 *     H-->>C: 409 Conflict
 *   else empty title or unsupported namespace
 *     U-->>H: InvalidTitleError
 *     H-->>C: 422 Validation Failed
 *   else D1 fails
 *     U-->>H: DatabaseError
 *     Note over H: log the cause
 *     H-->>C: 503 Service Unavailable
 *   end
 *   Note over H: The success body is parsed with its contract schema. A response that drifts<br/>from the contract throws, and app.onError answers 500
 * ```
 */
export const postPagesRouteHandler: RouteHandler<typeof postPagesRoute, Env> = (c) => {
  const data = c.req.valid('json')
  return Effect.runPromise(
    Effect.matchEffect(
      PageUseCase.createArticle({
        namespace: data.ns,
        title: data.title,
        body: data.body,
        comment: data.comment,
        isMinor: data.isMinor,
        user:
          c.var.session === null
            ? null
            : { id: c.var.session.user.id, name: c.var.session.user.name },
      }),
      {
        onSuccess: (value) => Effect.succeed(c.json(ArticleSchema.parse(value), 201)),
        onFailure: (error) =>
          Match.value(error).pipe(
            Match.tag('ConflictError', (error) =>
              Effect.succeed(
                c.json(
                  {
                    type: '/problems/conflict',
                    title: 'Conflict',
                    status: 409,
                    detail: error.message,
                    instance: c.req.path,
                  } as const,
                  409,
                  { 'Content-Type': 'application/problem+json' },
                ),
              ),
            ),
            Match.tag('InvalidTitleError', (error) =>
              Effect.succeed(
                c.json(
                  {
                    type: '/problems/validation-failed',
                    title: 'Validation Failed',
                    status: 422,
                    detail: 'The request failed validation. See `errors` for the offending fields.',
                    instance: c.req.path,
                    errors: [{ field: 'title', message: error.message }],
                  } as const,
                  422,
                  { 'Content-Type': 'application/problem+json' },
                ),
              ),
            ),
            Match.tag('DatabaseError', (error) =>
              Effect.logError('database error', error.cause).pipe(
                Effect.as(
                  c.json(
                    {
                      type: '/problems/service-unavailable',
                      title: 'Service Unavailable',
                      status: 503,
                      detail: 'The service is temporarily unavailable. Please retry.',
                      instance: c.req.path,
                    } as const,
                    503,
                    { 'Content-Type': 'application/problem+json' },
                  ),
                ),
              ),
            ),
            Match.exhaustive,
          ),
      },
    ),
  )
}

/**
 * `GET /pages/lookup` handler. Answers the page with the given title (normalized the same way it was created).
 *
 * Errors: NotFoundError → 404 / DatabaseError → 503. Errors are RFC 9457 problem documents (`application/problem+json`).
 *
 * ```mermaid
 * sequenceDiagram
 *   participant C as Client
 *   participant H as Handler
 *   participant U as UseCase
 *   C->>H: GET /pages/lookup?ns=&title=
 *   H->>U: readArticleByTitle
 *   alt success
 *     U-->>H: value
 *     H-->>C: 200 Article
 *   else no such page
 *     U-->>H: NotFoundError
 *     H-->>C: 404 Not Found
 *   else D1 fails
 *     U-->>H: DatabaseError
 *     Note over H: log the cause
 *     H-->>C: 503 Service Unavailable
 *   end
 *   Note over H: The success body is parsed with its contract schema. A response that drifts<br/>from the contract throws, and app.onError answers 500
 * ```
 */
export const getPagesLookupRouteHandler: RouteHandler<typeof getPagesLookupRoute, Env> = (c) => {
  const data = c.req.valid('query')
  return Effect.runPromise(
    Effect.matchEffect(PageUseCase.readArticleByTitle({ namespace: data.ns, title: data.title }), {
      onSuccess: (value) => Effect.succeed(c.json(ArticleSchema.parse(value), 200)),
      onFailure: (error) =>
        Match.value(error).pipe(
          Match.tag('NotFoundError', (error) =>
            Effect.succeed(
              c.json(
                {
                  type: '/problems/not-found',
                  title: 'Not Found',
                  status: 404,
                  detail: error.message,
                  instance: c.req.path,
                } as const,
                404,
                { 'Content-Type': 'application/problem+json' },
              ),
            ),
          ),
          Match.tag('DatabaseError', (error) =>
            Effect.logError('database error', error.cause).pipe(
              Effect.as(
                c.json(
                  {
                    type: '/problems/service-unavailable',
                    title: 'Service Unavailable',
                    status: 503,
                    detail: 'The service is temporarily unavailable. Please retry.',
                    instance: c.req.path,
                  } as const,
                  503,
                  { 'Content-Type': 'application/problem+json' },
                ),
              ),
            ),
          ),
          Match.exhaustive,
        ),
    }),
  )
}

/**
 * `GET /pages/{id}` handler. Answers the page with its current revision, rendered.
 *
 * Errors: NotFoundError → 404 / DatabaseError → 503. Errors are RFC 9457 problem documents (`application/problem+json`).
 *
 * ```mermaid
 * sequenceDiagram
 *   participant C as Client
 *   participant H as Handler
 *   participant U as UseCase
 *   C->>H: GET /pages/{id}
 *   H->>U: readArticle
 *   alt success
 *     U-->>H: value
 *     H-->>C: 200 Article
 *   else no such page
 *     U-->>H: NotFoundError
 *     H-->>C: 404 Not Found
 *   else D1 fails
 *     U-->>H: DatabaseError
 *     Note over H: log the cause
 *     H-->>C: 503 Service Unavailable
 *   end
 *   Note over H: The success body is parsed with its contract schema. A response that drifts<br/>from the contract throws, and app.onError answers 500
 * ```
 */
export const getPagesIdRouteHandler: RouteHandler<typeof getPagesIdRoute, Env> = (c) => {
  const data = c.req.valid('param')
  return Effect.runPromise(
    Effect.matchEffect(PageUseCase.readArticle({ pageId: data.id }), {
      onSuccess: (value) => Effect.succeed(c.json(ArticleSchema.parse(value), 200)),
      onFailure: (error) =>
        Match.value(error).pipe(
          Match.tag('NotFoundError', (error) =>
            Effect.succeed(
              c.json(
                {
                  type: '/problems/not-found',
                  title: 'Not Found',
                  status: 404,
                  detail: error.message,
                  instance: c.req.path,
                } as const,
                404,
                { 'Content-Type': 'application/problem+json' },
              ),
            ),
          ),
          Match.tag('DatabaseError', (error) =>
            Effect.logError('database error', error.cause).pipe(
              Effect.as(
                c.json(
                  {
                    type: '/problems/service-unavailable',
                    title: 'Service Unavailable',
                    status: 503,
                    detail: 'The service is temporarily unavailable. Please retry.',
                    instance: c.req.path,
                  } as const,
                  503,
                  { 'Content-Type': 'application/problem+json' },
                ),
              ),
            ),
          ),
          Match.exhaustive,
        ),
    }),
  )
}

/**
 * `PUT /pages/{id}` handler. Saves an edit as a new revision and answers the updated article.
 *
 * Errors: NotFoundError → 404 / ConflictError → 409 (someone saved first) / DatabaseError → 503. Errors are RFC 9457 problem documents (`application/problem+json`).
 *
 * ```mermaid
 * sequenceDiagram
 *   participant C as Client
 *   participant H as Handler
 *   participant U as UseCase
 *   C->>H: PUT /pages/{id}
 *   H->>U: updateArticle (user = c.var.session?.user)
 *   alt success
 *     U-->>H: value
 *     H-->>C: 200 Article
 *   else no such page
 *     U-->>H: NotFoundError
 *     H-->>C: 404 Not Found
 *   else someone saved first
 *     U-->>H: ConflictError
 *     H-->>C: 409 Conflict
 *   else D1 fails
 *     U-->>H: DatabaseError
 *     Note over H: log the cause
 *     H-->>C: 503 Service Unavailable
 *   end
 *   Note over H: The success body is parsed with its contract schema. A response that drifts<br/>from the contract throws, and app.onError answers 500
 * ```
 */
export const putPagesIdRouteHandler: RouteHandler<typeof putPagesIdRoute, Env> = (c) => {
  const data = { ...c.req.valid('param'), ...c.req.valid('json') }
  return Effect.runPromise(
    Effect.matchEffect(
      PageUseCase.updateArticle({
        pageId: data.id,
        baseRevisionId: data.baseRevisionId,
        body: data.body,
        comment: data.comment,
        isMinor: data.isMinor,
        user:
          c.var.session === null
            ? null
            : { id: c.var.session.user.id, name: c.var.session.user.name },
      }),
      {
        onSuccess: (value) => Effect.succeed(c.json(ArticleSchema.parse(value), 200)),
        onFailure: (error) =>
          Match.value(error).pipe(
            Match.tag('NotFoundError', (error) =>
              Effect.succeed(
                c.json(
                  {
                    type: '/problems/not-found',
                    title: 'Not Found',
                    status: 404,
                    detail: error.message,
                    instance: c.req.path,
                  } as const,
                  404,
                  { 'Content-Type': 'application/problem+json' },
                ),
              ),
            ),
            Match.tag('ConflictError', (error) =>
              Effect.succeed(
                c.json(
                  {
                    type: '/problems/conflict',
                    title: 'Conflict',
                    status: 409,
                    detail: error.message,
                    instance: c.req.path,
                  } as const,
                  409,
                  { 'Content-Type': 'application/problem+json' },
                ),
              ),
            ),
            Match.tag('DatabaseError', (error) =>
              Effect.logError('database error', error.cause).pipe(
                Effect.as(
                  c.json(
                    {
                      type: '/problems/service-unavailable',
                      title: 'Service Unavailable',
                      status: 503,
                      detail: 'The service is temporarily unavailable. Please retry.',
                      instance: c.req.path,
                    } as const,
                    503,
                    { 'Content-Type': 'application/problem+json' },
                  ),
                ),
              ),
            ),
            Match.exhaustive,
          ),
      },
    ),
  )
}

/**
 * `GET /pages/{id}/revisions` handler. Answers one page of the page's history, newest first.
 *
 * Errors: NotFoundError → 404 / DatabaseError → 503. Errors are RFC 9457 problem documents (`application/problem+json`).
 *
 * ```mermaid
 * sequenceDiagram
 *   participant C as Client
 *   participant H as Handler
 *   participant U as UseCase
 *   C->>H: GET /pages/{id}/revisions?page=&rows=
 *   H->>U: readRevisions
 *   alt success
 *     U-->>H: value
 *     H-->>C: 200 RevisionSummaryList
 *   else no such page
 *     U-->>H: NotFoundError
 *     H-->>C: 404 Not Found
 *   else D1 fails
 *     U-->>H: DatabaseError
 *     Note over H: log the cause
 *     H-->>C: 503 Service Unavailable
 *   end
 *   Note over H: The success body is parsed with its contract schema. A response that drifts<br/>from the contract throws, and app.onError answers 500
 * ```
 */
export const getPagesIdRevisionsRouteHandler: RouteHandler<typeof getPagesIdRevisionsRoute, Env> = (
  c,
) => {
  const data = { ...c.req.valid('param'), ...c.req.valid('query') }
  return Effect.runPromise(
    Effect.matchEffect(
      RevisionUseCase.readRevisions({ pageId: data.id, page: data.page, rows: data.rows }),
      {
        onSuccess: (value) => Effect.succeed(c.json(RevisionSummaryListSchema.parse(value), 200)),
        onFailure: (error) =>
          Match.value(error).pipe(
            Match.tag('NotFoundError', (error) =>
              Effect.succeed(
                c.json(
                  {
                    type: '/problems/not-found',
                    title: 'Not Found',
                    status: 404,
                    detail: error.message,
                    instance: c.req.path,
                  } as const,
                  404,
                  { 'Content-Type': 'application/problem+json' },
                ),
              ),
            ),
            Match.tag('DatabaseError', (error) =>
              Effect.logError('database error', error.cause).pipe(
                Effect.as(
                  c.json(
                    {
                      type: '/problems/service-unavailable',
                      title: 'Service Unavailable',
                      status: 503,
                      detail: 'The service is temporarily unavailable. Please retry.',
                      instance: c.req.path,
                    } as const,
                    503,
                    { 'Content-Type': 'application/problem+json' },
                  ),
                ),
              ),
            ),
            Match.exhaustive,
          ),
      },
    ),
  )
}
