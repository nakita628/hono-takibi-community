import { createRoute, z } from '@hono/zod-openapi'

export const MessageSchema = z
  .object({ message: z.string().openapi({ description: 'The message text' }) })
  .readonly()
  .openapi({
    required: ['message'],
    description: 'A greeting message.',
    example: { message: 'Hono🔥' },
  })
  .openapi('Message')

export const InternalServerProblemSchema = z
  .object({
    type: z
      .literal('/problems/internal-server-error')
      .openapi({ description: 'Problem type identifier (relative URI reference)' }),
    title: z
      .literal('Internal Server Error')
      .openapi({ description: 'Short human-readable summary of the problem type' }),
    status: z
      .literal(500)
      .openapi({ description: 'HTTP status code, repeated in the body as RFC 9457 allows' }),
    detail: z.string().openapi({ description: 'Human-readable explanation of this occurrence' }),
    instance: z
      .string()
      .openapi({ description: 'URI reference of this occurrence (the request path)' }),
  })
  .readonly()
  .openapi({
    required: ['type', 'title', 'status', 'detail', 'instance'],
    description: 'RFC 9457 problem details for an unexpected server failure.',
    example: {
      type: '/problems/internal-server-error',
      title: 'Internal Server Error',
      status: 500,
      detail: 'An unexpected error occurred.',
      instance: '/api/hello',
    },
  })
  .openapi('InternalServerProblem')

export const getHelloRoute = createRoute({
  method: 'get',
  path: '/hello',
  tags: ['hello'],
  description: 'Returns a greeting message.',
  operationId: 'readHello',
  responses: {
    200: {
      description: 'The request has succeeded.',
      content: { 'application/json': { schema: MessageSchema } },
    },
    500: {
      description:
        '500 Internal Server Error (`application/problem+json`), returned by app.onError.',
      content: { 'application/problem+json': { schema: InternalServerProblemSchema } },
    },
  },
} as const)
