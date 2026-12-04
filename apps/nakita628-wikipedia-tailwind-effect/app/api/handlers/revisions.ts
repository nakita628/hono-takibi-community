import type { RouteHandler } from '@hono/zod-openapi'
import { Effect, Match } from 'effect'

import type { getRevisionsIdRoute } from '@/app/api/routes'
import { RevisionSchema } from '@/app/api/routes'
import * as RevisionUseCase from '@/app/api/usecases'
import type { Env } from '@/app/lib/auth'

/**
 * `GET /revisions/{id}` handler. Answers one revision, rendered, and whether it is the current one.
 *
 * Errors: NotFoundError → 404 / DatabaseError → 503. Errors are RFC 9457 problem documents (`application/problem+json`).
 *
 * ```mermaid
 * sequenceDiagram
 *   participant C as Client
 *   participant H as Handler
 *   participant U as UseCase
 *   C->>H: GET /revisions/{id}
 *   H->>U: readRevision
 *   alt success
 *     U-->>H: value
 *     H-->>C: 200 Revision
 *   else no such revision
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
export const getRevisionsIdRouteHandler: RouteHandler<typeof getRevisionsIdRoute, Env> = (c) => {
  const data = c.req.valid('param')
  return Effect.runPromise(
    Effect.matchEffect(RevisionUseCase.readRevision({ revisionId: data.id }), {
      onSuccess: (value) => Effect.succeed(c.json(RevisionSchema.parse(value), 200)),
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
