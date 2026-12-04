import { createRoute, z } from '@hono/zod-openapi'

export const NamespaceNumberSchema = z.coerce
  .number({ error: 'Namespace must be an integer from 0 to 15' })
  .pipe(
    z
      .int32({ error: 'Namespace must be an integer from 0 to 15' })
      .min(0, { error: 'Namespace must be an integer from 0 to 15' })
      .max(15, { error: 'Namespace must be an integer from 0 to 15' }),
  )
  .prefault(0)
  .brand<'Namespace'>()
  .openapi({ description: 'Namespace (0 = article, 1 = talk, ...).' })
  .openapi('NamespaceNumber')

export const PageSchema = z.coerce
  .number()
  .pipe(z.int32().min(1))
  .prefault(1)
  .brand<'Page'>()
  .openapi({ description: 'Page number (1 or greater).' })
  .openapi('Page')

export const RowsSchema = z.coerce
  .number()
  .pipe(z.int32().min(1).max(100))
  .prefault(50)
  .brand<'Rows'>()
  .openapi({ description: 'Rows per page (1-100).' })
  .openapi('Rows')

export const PageSummarySchema = z
  .object({
    id: z.string().openapi({ description: 'Page ID' }),
    ns: z.int32().openapi({ description: 'Namespace' }),
    title: z.string().openapi({ description: 'Normalized title (spaces as `_`)' }),
    displayTitle: z.string().openapi({ description: 'Title for display' }),
    updatedAt: z
      .date()
      .transform((date) => date.toISOString())
      .openapi({ description: 'Time of the latest revision (ISO 8601)' }),
  })
  .readonly()
  .openapi({
    required: ['id', 'ns', 'title', 'displayTitle', 'updatedAt'],
    description: 'A page as listed in the page index.',
    example: {
      id: 'p1b2c3d4e5f6g7h8i9j0k1l2',
      ns: 0,
      title: 'Hono_(web_framework)',
      displayTitle: 'Hono (web framework)',
      updatedAt: '2026-07-28T06:00:00.000Z',
    },
  })
  .openapi('PageSummary')

export const PageSummaryListSchema = z
  .array(PageSummarySchema)
  .readonly()
  .openapi({ description: 'Page summaries (most recently edited first)' })
  .openapi('PageSummaryList')

export const FieldErrorSchema = z
  .object({
    field: z
      .string()
      .openapi({ description: 'Dot-separated path of the field the error occurred on' }),
    message: z.string().openapi({ description: 'Error message' }),
  })
  .readonly()
  .openapi({
    required: ['field', 'message'],
    description: 'Field error.',
    example: { field: 'title', message: 'Title is required' },
  })
  .openapi('FieldError')

export const ValidationProblemSchema = z
  .object({
    type: z
      .literal('/problems/validation-failed')
      .openapi({
        description:
          'Problem type identifier (relative URI reference, resolved against the API base URI)',
      }),
    title: z
      .literal('Validation Failed')
      .openapi({ description: 'Short, human-readable summary of the problem type' }),
    status: z
      .literal(422)
      .openapi({ description: 'HTTP status code, restated in the body per RFC 9457' }),
    detail: z
      .string()
      .openapi({ description: 'Human-readable explanation specific to this occurrence' }),
    instance: z
      .string()
      .openapi({ description: 'URI reference identifying this occurrence (the request path)' }),
    errors: z
      .array(FieldErrorSchema)
      .readonly()
      .openapi({ description: 'Extension member: one entry per field that failed validation' }),
  })
  .readonly()
  .openapi({
    required: ['type', 'title', 'status', 'detail', 'instance', 'errors'],
    description:
      'RFC 9457 Problem Details for a request that failed validation.\n`errors` is an extension member — RFC 9457 §3.2 lets a problem type add its own.',
    example: {
      type: '/problems/validation-failed',
      title: 'Validation Failed',
      status: 422,
      detail: 'The request failed validation. See `errors` for the offending fields.',
      instance: '/api/pages',
      errors: [{ field: 'title', message: 'Title is required' }],
    },
  })
  .openapi('ValidationProblem')

export const InternalServerProblemSchema = z
  .object({
    type: z
      .literal('/problems/internal-server-error')
      .openapi({
        description:
          'Problem type identifier (relative URI reference, resolved against the API base URI)',
      }),
    title: z
      .literal('Internal Server Error')
      .openapi({ description: 'Short, human-readable summary of the problem type' }),
    status: z
      .literal(500)
      .openapi({ description: 'HTTP status code, restated in the body per RFC 9457' }),
    detail: z
      .string()
      .openapi({ description: 'Human-readable explanation specific to this occurrence' }),
    instance: z
      .string()
      .openapi({ description: 'URI reference identifying this occurrence (the request path)' }),
  })
  .readonly()
  .openapi({
    required: ['type', 'title', 'status', 'detail', 'instance'],
    description: 'RFC 9457 Problem Details for an internal server error response.',
    example: {
      type: '/problems/internal-server-error',
      title: 'Internal Server Error',
      status: 500,
      detail: 'An unexpected error occurred.',
      instance: '/api/pages',
    },
  })
  .openapi('InternalServerProblem')

export const ServiceUnavailableProblemSchema = z
  .object({
    type: z
      .literal('/problems/service-unavailable')
      .openapi({
        description:
          'Problem type identifier (relative URI reference, resolved against the API base URI)',
      }),
    title: z
      .literal('Service Unavailable')
      .openapi({ description: 'Short, human-readable summary of the problem type' }),
    status: z
      .literal(503)
      .openapi({ description: 'HTTP status code, restated in the body per RFC 9457' }),
    detail: z
      .string()
      .openapi({ description: 'Human-readable explanation specific to this occurrence' }),
    instance: z
      .string()
      .openapi({ description: 'URI reference identifying this occurrence (the request path)' }),
  })
  .readonly()
  .openapi({
    required: ['type', 'title', 'status', 'detail', 'instance'],
    description: 'RFC 9457 Problem Details for a service unavailable response.',
    example: {
      type: '/problems/service-unavailable',
      title: 'Service Unavailable',
      status: 503,
      detail: 'The service is temporarily unavailable. Please retry.',
      instance: '/api/pages',
    },
  })
  .openapi('ServiceUnavailableProblem')

export const InlineSchema = z
  .object({
    kind: z
      .enum(['text', 'link', 'extlink', 'bold', 'italic'])
      .openapi({ description: 'Which kind this is' }),
    text: z.string().openapi({ description: 'Text shown to the reader' }),
    target: z
      .string()
      .nullable()
      .openapi({
        description: 'Link target: a page title for `link`, a URL for `extlink`, null otherwise',
      }),
    exists: z
      .boolean()
      .openapi({
        description: 'Whether the linked page exists (always false for anything but `link`)',
      }),
  })
  .readonly()
  .openapi({
    required: ['kind', 'text', 'target', 'exists'],
    description: 'An inline element of a block: text, a link or emphasis.',
    example: { kind: 'link', text: 'web framework', target: 'Web framework', exists: true },
  })
  .openapi('Inline')

export const ListItemSchema = z
  .object({
    inlines: z
      .array(InlineSchema)
      .readonly()
      .openapi({ description: "The item's inline elements" }),
  })
  .readonly()
  .openapi({
    required: ['inlines'],
    description: 'One item of a bullet list.',
    example: {
      inlines: [
        { kind: 'text', text: 'Runs on any JavaScript runtime', target: null, exists: false },
      ],
    },
  })
  .openapi('ListItem')

export const BlockSchema = z
  .object({
    kind: z
      .enum(['heading', 'paragraph', 'list', 'quote'])
      .openapi({ description: 'Which kind this is' }),
    level: z.int32().openapi({ description: 'Heading level (2-4); 0 for anything but a heading' }),
    anchor: z
      .string()
      .openapi({
        description: 'Heading anchor (unique in the page); empty for anything but a heading',
      }),
    inlines: z
      .array(InlineSchema)
      .readonly()
      .openapi({ description: "The block's inline elements (empty for a list)" }),
    items: z
      .array(ListItemSchema)
      .readonly()
      .openapi({ description: "The list's items (empty for anything but a list)" }),
  })
  .readonly()
  .openapi({
    required: ['kind', 'level', 'anchor', 'inlines', 'items'],
    description: 'A block of the rendered body: a heading, a paragraph, a bullet list or a quote.',
    example: {
      kind: 'paragraph',
      level: 0,
      anchor: '',
      inlines: [
        { kind: 'text', text: 'Hono is a small, fast web framework.', target: null, exists: false },
      ],
      items: [],
    },
  })
  .openapi('Block')

export const RevisionSummarySchema = z
  .object({
    id: z.string().openapi({ description: 'Revision ID' }),
    parentId: z
      .string()
      .nullable()
      .openapi({ description: 'The revision this was edited from (null for the first revision)' }),
    comment: z.string().openapi({ description: 'Edit summary' }),
    isMinor: z.boolean().openapi({ description: 'Whether the editor marked it as a minor edit' }),
    byteSize: z.int32().openapi({ description: 'UTF-8 byte size of the body' }),
    byteDiff: z.int32().openapi({ description: 'Byte size change from the parent revision' }),
    author: z
      .string()
      .nullable()
      .openapi({
        description: 'Display name of the signed-in user who saved it (null for an anonymous edit)',
      }),
    createdAt: z
      .date()
      .transform((date) => date.toISOString())
      .openapi({ description: 'Creation time (ISO 8601)' }),
  })
  .readonly()
  .openapi({
    required: [
      'id',
      'parentId',
      'comment',
      'isMinor',
      'byteSize',
      'byteDiff',
      'author',
      'createdAt',
    ],
    description: 'A revision without its body, as listed in a page history.',
    example: {
      id: 'r1b2c3d4e5f6g7h8i9j0k1l2',
      parentId: 'r0a1b2c3d4e5f6g7h8i9j0k1',
      comment: 'Add a section about supported runtimes',
      isMinor: false,
      byteSize: 4820,
      byteDiff: 312,
      author: 'Alice',
      createdAt: '2026-07-28T06:00:00.000Z',
    },
  })
  .openapi('RevisionSummary')

export const ArticleSchema = z
  .object({
    id: z.string().openapi({ description: 'Page ID' }),
    ns: z.int32().openapi({ description: 'Namespace' }),
    title: z.string().openapi({ description: 'Normalized title (spaces as `_`)' }),
    displayTitle: z
      .string()
      .openapi({ description: 'Title for display (with the namespace prefix, spaces as spaces)' }),
    blocks: z.array(BlockSchema).readonly().openapi({ description: 'The current body, rendered' }),
    body: z.string().openapi({ description: 'The current body (wikitext)' }),
    categories: z
      .array(z.string())
      .readonly()
      .openapi({ description: 'Categories named in the body with `[[Category:...]]`' }),
    redirectTo: z
      .string()
      .nullable()
      .openapi({
        description:
          'Display title the page redirects to with `#REDIRECT [[...]]` (null when it is not a redirect)',
      }),
    latestRevision: RevisionSummarySchema.openapi({ description: 'The current revision' }),
  })
  .readonly()
  .openapi({
    required: [
      'id',
      'ns',
      'title',
      'displayTitle',
      'blocks',
      'body',
      'categories',
      'redirectTo',
      'latestRevision',
    ],
    description: 'A page with its current text, rendered into blocks.',
    example: {
      id: 'p1b2c3d4e5f6g7h8i9j0k1l2',
      ns: 0,
      title: 'Hono_(web_framework)',
      displayTitle: 'Hono (web framework)',
      blocks: [
        {
          kind: 'heading',
          level: 2,
          anchor: 'Overview',
          inlines: [{ kind: 'text', text: 'Overview', target: null, exists: false }],
          items: [],
        },
      ],
      body: '== Overview ==\nHono is a small, fast web framework.',
      categories: ['Web frameworks'],
      redirectTo: null,
      latestRevision: {
        id: 'r1b2c3d4e5f6g7h8i9j0k1l2',
        parentId: 'r0a1b2c3d4e5f6g7h8i9j0k1',
        comment: 'Add a section about supported runtimes',
        isMinor: false,
        byteSize: 4820,
        byteDiff: 312,
        author: 'Alice',
        createdAt: '2026-07-28T06:00:00.000Z',
      },
    },
  })
  .openapi('Article')

export const ConflictProblemSchema = z
  .object({
    type: z
      .literal('/problems/conflict')
      .openapi({
        description:
          'Problem type identifier (relative URI reference, resolved against the API base URI)',
      }),
    title: z
      .literal('Conflict')
      .openapi({ description: 'Short, human-readable summary of the problem type' }),
    status: z
      .literal(409)
      .openapi({ description: 'HTTP status code, restated in the body per RFC 9457' }),
    detail: z
      .string()
      .openapi({ description: 'Human-readable explanation specific to this occurrence' }),
    instance: z
      .string()
      .openapi({ description: 'URI reference identifying this occurrence (the request path)' }),
  })
  .readonly()
  .openapi({
    required: ['type', 'title', 'status', 'detail', 'instance'],
    description: 'RFC 9457 Problem Details for a conflict response.',
    example: {
      type: '/problems/conflict',
      title: 'Conflict',
      status: 409,
      detail: 'The page was edited by someone else since you started editing.',
      instance: '/api/pages/p1b2c3d4e5f6g7h8i9j0k1l2',
    },
  })
  .openapi('ConflictProblem')

export const PageTitleSchema = z
  .string({ error: 'Title is required' })
  .trim()
  .regex(/^[^#<>\[\]|{}\/]+$/, { error: 'Title cannot contain # < > [ ] | { } /' })
  .min(1, { error: 'Title is required' })
  .max(255, { error: 'Title is required' })
  .brand<'PageTitle'>()
  .openapi({ description: 'Page title (1-255 characters).' })
  .openapi('PageTitle')

export const PageCreateSchema = z
  .object({
    ns: NamespaceNumberSchema.openapi({ description: 'Namespace' }),
    title: PageTitleSchema.openapi({ description: 'Title as typed (normalized by the server)' }),
    body: z
      .string({ error: 'Body is required' })
      .trim()
      .max(200000, { error: 'Body is required' })
      .openapi({ description: 'Body (wikitext)' }),
    comment: z.string().trim().max(500).openapi({ description: 'Edit summary' }),
    isMinor: z.boolean().openapi({ description: 'Whether this is a minor edit' }),
  })
  .readonly()
  .openapi({
    required: ['ns', 'title', 'body', 'comment', 'isMinor'],
    description: 'Body of a request that creates a page with its first revision.',
    example: {
      ns: 0,
      title: 'Hono (web framework)',
      body: '== Overview ==\nHono is a small, fast web framework.',
      comment: 'Create the page',
      isMinor: false,
    },
  })
  .openapi('PageCreate')

export const NotFoundProblemSchema = z
  .object({
    type: z
      .literal('/problems/not-found')
      .openapi({
        description:
          'Problem type identifier (relative URI reference, resolved against the API base URI)',
      }),
    title: z
      .literal('Not Found')
      .openapi({ description: 'Short, human-readable summary of the problem type' }),
    status: z
      .literal(404)
      .openapi({ description: 'HTTP status code, restated in the body per RFC 9457' }),
    detail: z
      .string()
      .openapi({ description: 'Human-readable explanation specific to this occurrence' }),
    instance: z
      .string()
      .openapi({ description: 'URI reference identifying this occurrence (the request path)' }),
  })
  .readonly()
  .openapi({
    required: ['type', 'title', 'status', 'detail', 'instance'],
    description: 'RFC 9457 Problem Details for a not found response.',
    example: {
      type: '/problems/not-found',
      title: 'Not Found',
      status: 404,
      detail: 'Page not found.',
      instance: '/api/pages/p1b2c3d4e5f6g7h8i9j0k1l2',
    },
  })
  .openapi('NotFoundProblem')

export const PageIdSchema = z
  .cuid2({ error: 'Invalid Page ID format' })
  .brand<'PageId'>()
  .openapi({ description: 'Page ID (server-issued cuid2, 24 alphanumeric chars).' })
  .openapi('PageId')

export const RevisionIdSchema = z
  .cuid2({ error: 'Invalid Revision ID format' })
  .brand<'RevisionId'>()
  .openapi({ description: 'Revision ID (server-issued cuid2, 24 alphanumeric chars).' })
  .openapi('RevisionId')

export const RevisionCreateSchema = z
  .object({
    body: z
      .string({ error: 'Body is required' })
      .trim()
      .max(200000, { error: 'Body is required' })
      .openapi({ description: 'Body (wikitext)' }),
    comment: z.string().trim().max(500).openapi({ description: 'Edit summary' }),
    isMinor: z.boolean().openapi({ description: 'Whether this is a minor edit' }),
    baseRevisionId: RevisionIdSchema.openapi({
      description:
        'The revision the edit started from; the save conflicts if the page has moved on',
    }),
  })
  .readonly()
  .openapi({
    required: ['body', 'comment', 'isMinor', 'baseRevisionId'],
    description: 'Body of a request that saves an edit as a new revision.',
    example: {
      body: '== Overview ==\nHono is a small, fast web framework built for the edge.',
      comment: 'Add a section about supported runtimes',
      isMinor: false,
      baseRevisionId: 'r0a1b2c3d4e5f6g7h8i9j0k1',
    },
  })
  .openapi('RevisionCreate')

export const RevisionSummaryListSchema = z
  .array(RevisionSummarySchema)
  .readonly()
  .openapi({ description: 'Revision summaries of one page (newest first)' })
  .openapi('RevisionSummaryList')

export const RevisionSchema = z
  .object({
    summary: RevisionSummarySchema.openapi({ description: "The revision's metadata" }),
    pageId: z.string().openapi({ description: 'The page this revision belongs to' }),
    ns: z.int32().openapi({ description: 'Namespace of the page' }),
    title: z.string().openapi({ description: 'Normalized title of the page' }),
    displayTitle: z.string().openapi({ description: 'Title of the page for display' }),
    blocks: z
      .array(BlockSchema)
      .readonly()
      .openapi({ description: "The revision's body, rendered" }),
    body: z.string().openapi({ description: "The revision's body (wikitext)" }),
    isLatest: z.boolean().openapi({ description: "Whether this is the page's current revision" }),
  })
  .readonly()
  .openapi({
    required: ['summary', 'pageId', 'ns', 'title', 'displayTitle', 'blocks', 'body', 'isLatest'],
    description: 'One revision of a page, rendered.',
    example: {
      summary: {
        id: 'r1b2c3d4e5f6g7h8i9j0k1l2',
        parentId: 'r0a1b2c3d4e5f6g7h8i9j0k1',
        comment: 'Add a section about supported runtimes',
        isMinor: false,
        byteSize: 4820,
        byteDiff: 312,
        author: 'Alice',
        createdAt: '2026-07-28T06:00:00.000Z',
      },
      pageId: 'p1b2c3d4e5f6g7h8i9j0k1l2',
      ns: 0,
      title: 'Hono_(web_framework)',
      displayTitle: 'Hono (web framework)',
      blocks: [
        {
          kind: 'paragraph',
          level: 0,
          anchor: '',
          inlines: [
            {
              kind: 'text',
              text: 'Hono is a small, fast web framework.',
              target: null,
              exists: false,
            },
          ],
          items: [],
        },
      ],
      body: 'Hono is a small, fast web framework.',
      isLatest: true,
    },
  })
  .openapi('Revision')

export const SessionCookieAuthSecurityScheme = {
  type: 'apiKey',
  in: 'cookie',
  name: '__Secure-better-auth.session_token',
  description:
    "Better Auth's session cookie. Signing in is optional, as on Wikipedia: anonymous requests are\nserved too, and a signed-in edit records its author. Signing in itself goes through Better\nAuth's own `/api/auth/*` endpoints, which are outside this contract.\n\nThe name is the production one: a deployed build sets `Secure` cookies, which Better Auth names\nwith the `__Secure-` prefix. `pnpm dev` (plain http) uses `better-auth.session_token`.",
} as const

export const getPagesRoute = createRoute({
  method: 'get',
  path: '/pages',
  tags: ['pages'],
  summary: 'Page list',
  description: 'Read pages, most recently edited first.',
  operationId: 'readPages',
  request: {
    query: z.object({
      ns: NamespaceNumberSchema.openapi({
        param: {
          name: 'ns',
          in: 'query',
          required: false,
          description: 'Only pages in this namespace (all namespaces when omitted)',
          schema: { $ref: '#/components/schemas/namespaceNumber' },
          explode: false,
        },
      }).exactOptional(),
      page: PageSchema.openapi({
        param: {
          name: 'page',
          in: 'query',
          required: true,
          description: 'Page number, from 1',
          schema: { $ref: '#/components/schemas/page' },
          explode: false,
        },
      }),
      rows: RowsSchema.openapi({
        param: {
          name: 'rows',
          in: 'query',
          required: true,
          description: 'Rows per page',
          schema: { $ref: '#/components/schemas/rows' },
          explode: false,
        },
      }),
    }),
  },
  responses: {
    200: { description: 'OK', content: { 'application/json': { schema: PageSummaryListSchema } } },
    422: {
      description: '422 Validation Failed (`application/problem+json`)',
      content: { 'application/problem+json': { schema: ValidationProblemSchema } },
    },
    500: {
      description:
        '500 Internal Server Error (`application/problem+json`), returned by app.onError',
      content: { 'application/problem+json': { schema: InternalServerProblemSchema } },
    },
    503: {
      description: '503 Service Unavailable (`application/problem+json`): D1 failed',
      content: { 'application/problem+json': { schema: ServiceUnavailableProblemSchema } },
    },
  },
  security: [{}, { SessionCookieAuth: [] }],
} as const)

export const postPagesRoute = createRoute({
  method: 'post',
  path: '/pages',
  tags: ['pages'],
  summary: 'Create a page',
  description: 'Create a page with its first revision.',
  operationId: 'createPage',
  request: {
    body: { content: { 'application/json': { schema: PageCreateSchema } }, required: true },
  },
  responses: {
    201: {
      description: 'Created: the new page',
      content: { 'application/json': { schema: ArticleSchema } },
    },
    409: {
      description: '409 Conflict (`application/problem+json`)',
      content: { 'application/problem+json': { schema: ConflictProblemSchema } },
    },
    422: {
      description: '422 Validation Failed (`application/problem+json`)',
      content: { 'application/problem+json': { schema: ValidationProblemSchema } },
    },
    500: {
      description:
        '500 Internal Server Error (`application/problem+json`), returned by app.onError',
      content: { 'application/problem+json': { schema: InternalServerProblemSchema } },
    },
    503: {
      description: '503 Service Unavailable (`application/problem+json`): D1 failed',
      content: { 'application/problem+json': { schema: ServiceUnavailableProblemSchema } },
    },
  },
  security: [{}, { SessionCookieAuth: [] }],
} as const)

export const getPagesLookupRoute = createRoute({
  method: 'get',
  path: '/pages/lookup',
  tags: ['pages'],
  summary: 'Resolve a page by title',
  description: 'Read a page by its title.',
  operationId: 'readPageByTitle',
  request: {
    query: z.object({
      ns: NamespaceNumberSchema.openapi({
        param: {
          name: 'ns',
          in: 'query',
          required: true,
          description: 'Namespace used when the title has no namespace prefix',
          schema: { $ref: '#/components/schemas/namespaceNumber' },
          explode: false,
        },
      }),
      title: PageTitleSchema.openapi({
        param: {
          name: 'title',
          in: 'query',
          required: true,
          description: 'Title as typed; it is normalized the same way it was created',
          schema: { $ref: '#/components/schemas/pageTitle' },
          explode: false,
        },
      }),
    }),
  },
  responses: {
    200: { description: 'OK', content: { 'application/json': { schema: ArticleSchema } } },
    404: {
      description: '404 Not Found (`application/problem+json`)',
      content: { 'application/problem+json': { schema: NotFoundProblemSchema } },
    },
    422: {
      description: '422 Validation Failed (`application/problem+json`)',
      content: { 'application/problem+json': { schema: ValidationProblemSchema } },
    },
    500: {
      description:
        '500 Internal Server Error (`application/problem+json`), returned by app.onError',
      content: { 'application/problem+json': { schema: InternalServerProblemSchema } },
    },
    503: {
      description: '503 Service Unavailable (`application/problem+json`): D1 failed',
      content: { 'application/problem+json': { schema: ServiceUnavailableProblemSchema } },
    },
  },
  security: [{}, { SessionCookieAuth: [] }],
} as const)

export const getPagesIdRoute = createRoute({
  method: 'get',
  path: '/pages/{id}',
  tags: ['pages'],
  summary: 'Get a page',
  description: 'Read a page.',
  operationId: 'readPage',
  request: {
    params: z.object({
      id: PageIdSchema.openapi({
        param: {
          name: 'id',
          in: 'path',
          required: true,
          description: 'Page ID',
          schema: { $ref: '#/components/schemas/pageId' },
        },
      }),
    }),
  },
  responses: {
    200: { description: 'OK', content: { 'application/json': { schema: ArticleSchema } } },
    404: {
      description: '404 Not Found (`application/problem+json`)',
      content: { 'application/problem+json': { schema: NotFoundProblemSchema } },
    },
    422: {
      description: '422 Validation Failed (`application/problem+json`)',
      content: { 'application/problem+json': { schema: ValidationProblemSchema } },
    },
    500: {
      description:
        '500 Internal Server Error (`application/problem+json`), returned by app.onError',
      content: { 'application/problem+json': { schema: InternalServerProblemSchema } },
    },
    503: {
      description: '503 Service Unavailable (`application/problem+json`): D1 failed',
      content: { 'application/problem+json': { schema: ServiceUnavailableProblemSchema } },
    },
  },
  security: [{}, { SessionCookieAuth: [] }],
} as const)

export const putPagesIdRoute = createRoute({
  method: 'put',
  path: '/pages/{id}',
  tags: ['pages'],
  summary: 'Save an edit',
  description: 'Save an edit as a new revision.',
  operationId: 'updatePage',
  request: {
    params: z.object({
      id: PageIdSchema.openapi({
        param: {
          name: 'id',
          in: 'path',
          required: true,
          description: 'Page ID',
          schema: { $ref: '#/components/schemas/pageId' },
        },
      }),
    }),
    body: { content: { 'application/json': { schema: RevisionCreateSchema } }, required: true },
  },
  responses: {
    200: { description: 'OK', content: { 'application/json': { schema: ArticleSchema } } },
    404: {
      description: '404 Not Found (`application/problem+json`)',
      content: { 'application/problem+json': { schema: NotFoundProblemSchema } },
    },
    409: {
      description: '409 Conflict (`application/problem+json`)',
      content: { 'application/problem+json': { schema: ConflictProblemSchema } },
    },
    422: {
      description: '422 Validation Failed (`application/problem+json`)',
      content: { 'application/problem+json': { schema: ValidationProblemSchema } },
    },
    500: {
      description:
        '500 Internal Server Error (`application/problem+json`), returned by app.onError',
      content: { 'application/problem+json': { schema: InternalServerProblemSchema } },
    },
    503: {
      description: '503 Service Unavailable (`application/problem+json`): D1 failed',
      content: { 'application/problem+json': { schema: ServiceUnavailableProblemSchema } },
    },
  },
  security: [{}, { SessionCookieAuth: [] }],
} as const)

export const getPagesIdRevisionsRoute = createRoute({
  method: 'get',
  path: '/pages/{id}/revisions',
  tags: ['pages'],
  summary: 'Page history',
  description: "Read a page's revisions, newest first.",
  operationId: 'readRevisions',
  request: {
    params: z.object({
      id: PageIdSchema.openapi({
        param: {
          name: 'id',
          in: 'path',
          required: true,
          description: 'Page ID',
          schema: { $ref: '#/components/schemas/pageId' },
        },
      }),
    }),
    query: z.object({
      page: PageSchema.openapi({
        param: {
          name: 'page',
          in: 'query',
          required: true,
          description: 'Page number, from 1',
          schema: { $ref: '#/components/schemas/page' },
          explode: false,
        },
      }),
      rows: RowsSchema.openapi({
        param: {
          name: 'rows',
          in: 'query',
          required: true,
          description: 'Rows per page',
          schema: { $ref: '#/components/schemas/rows' },
          explode: false,
        },
      }),
    }),
  },
  responses: {
    200: {
      description: 'OK',
      content: { 'application/json': { schema: RevisionSummaryListSchema } },
    },
    404: {
      description: '404 Not Found (`application/problem+json`)',
      content: { 'application/problem+json': { schema: NotFoundProblemSchema } },
    },
    422: {
      description: '422 Validation Failed (`application/problem+json`)',
      content: { 'application/problem+json': { schema: ValidationProblemSchema } },
    },
    500: {
      description:
        '500 Internal Server Error (`application/problem+json`), returned by app.onError',
      content: { 'application/problem+json': { schema: InternalServerProblemSchema } },
    },
    503: {
      description: '503 Service Unavailable (`application/problem+json`): D1 failed',
      content: { 'application/problem+json': { schema: ServiceUnavailableProblemSchema } },
    },
  },
  security: [{}, { SessionCookieAuth: [] }],
} as const)

export const getRevisionsIdRoute = createRoute({
  method: 'get',
  path: '/revisions/{id}',
  tags: ['revisions'],
  summary: 'Get a revision',
  description: 'Read a revision.',
  operationId: 'readRevision',
  request: {
    params: z.object({
      id: RevisionIdSchema.openapi({
        param: {
          name: 'id',
          in: 'path',
          required: true,
          description: 'Revision ID',
          schema: { $ref: '#/components/schemas/revisionId' },
        },
      }),
    }),
  },
  responses: {
    200: { description: 'OK', content: { 'application/json': { schema: RevisionSchema } } },
    404: {
      description: '404 Not Found (`application/problem+json`)',
      content: { 'application/problem+json': { schema: NotFoundProblemSchema } },
    },
    422: {
      description: '422 Validation Failed (`application/problem+json`)',
      content: { 'application/problem+json': { schema: ValidationProblemSchema } },
    },
    500: {
      description:
        '500 Internal Server Error (`application/problem+json`), returned by app.onError',
      content: { 'application/problem+json': { schema: InternalServerProblemSchema } },
    },
    503: {
      description: '503 Service Unavailable (`application/problem+json`): D1 failed',
      content: { 'application/problem+json': { schema: ServiceUnavailableProblemSchema } },
    },
  },
  security: [{}, { SessionCookieAuth: [] }],
} as const)
