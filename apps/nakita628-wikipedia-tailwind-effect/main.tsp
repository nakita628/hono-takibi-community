import "@typespec/http";
import "@typespec/openapi";

using Http;
using OpenAPI;

@service(#{ title: "nakita628-wikipedia-tailwind-effect API" })
@info(#{ version: "1.0.0" })
namespace WikipediaApi;

/**
 * Better Auth's session cookie. Signing in is optional, as on Wikipedia: anonymous requests are
 * served too, and a signed-in edit records its author. Signing in itself goes through Better
 * Auth's own `/api/auth/*` endpoints, which are outside this contract.
 *
 * The name is the production one: a deployed build sets `Secure` cookies, which Better Auth names
 * with the `__Secure-` prefix. `pnpm dev` (plain http) uses `better-auth.session_token`.
 */
model SessionCookieAuth is ApiKeyAuth<
  ApiKeyLocation.cookie,
  "__Secure-better-auth.session_token"
>;

alias dateTimeTransform = "z.date().transform((date) => date.toISOString())";

/** Page ID (server-issued cuid2, 24 alphanumeric chars). */
@format("cuid2")
@extension("x-error-message", "Invalid Page ID format")
@extension("x-brand", "PageId")
scalar pageId extends string;

/** Revision ID (server-issued cuid2, 24 alphanumeric chars). */
@format("cuid2")
@extension("x-error-message", "Invalid Revision ID format")
@extension("x-brand", "RevisionId")
scalar revisionId extends string;

/** Page title (1-255 characters). */
@minLength(1)
@maxLength(255)
@pattern("^[^#<>\\[\\]|{}/]+$")
@extension("x-error-message", "Title is required")
@extension("x-pattern-message", "Title cannot contain # < > [ ] | { } /")
@extension("x-brand", "PageTitle")
@extension("x-trim", true)
scalar pageTitle extends string;

/** Namespace (0 = article, 1 = talk, ...). */
@minValue(0)
@maxValue(15)
@extension("x-coerce", true)
@extension("x-prefault", 0)
@extension("x-error-message", "Namespace must be an integer from 0 to 15")
@extension("x-brand", "Namespace")
scalar namespaceNumber extends int32;

/** Page number (1 or greater). */
@minValue(1)
@extension("x-coerce", true)
@extension("x-prefault", 1)
@extension("x-brand", "Page")
scalar page extends int32;

/** Rows per page (1-100). */
@minValue(1)
@maxValue(100)
@extension("x-coerce", true)
@extension("x-prefault", 50)
@extension("x-brand", "Rows")
scalar rows extends int32;

/** An inline element of a block: text, a link or emphasis. */
@example(#{
  kind: "link",
  text: "web framework",
  target: "Web framework",
  exists: true,
})
model Inline {
  /** Which kind this is */
  kind: "text" | "link" | "extlink" | "bold" | "italic";

  /** Text shown to the reader */
  text: string;

  /** Link target: a page title for `link`, a URL for `extlink`, null otherwise */
  target: string | null;

  /** Whether the linked page exists (always false for anything but `link`) */
  exists: boolean;
}

/** One item of a bullet list. */
@example(#{
  inlines: #[
    #{
      kind: "text",
      text: "Runs on any JavaScript runtime",
      target: null,
      exists: false,
    }
  ],
})
model ListItem {
  /** The item's inline elements */
  inlines: Inline[];
}

/** A block of the rendered body: a heading, a paragraph, a bullet list or a quote. */
@example(#{
  kind: "paragraph",
  level: 0,
  anchor: "",
  inlines: #[
    #{
      kind: "text",
      text: "Hono is a small, fast web framework.",
      target: null,
      exists: false,
    }
  ],
  items: #[],
})
model Block {
  /** Which kind this is */
  kind: "heading" | "paragraph" | "list" | "quote";

  /** Heading level (2-4); 0 for anything but a heading */
  level: int32;

  /** Heading anchor (unique in the page); empty for anything but a heading */
  anchor: string;

  /** The block's inline elements (empty for a list) */
  inlines: Inline[];

  /** The list's items (empty for anything but a list) */
  items: ListItem[];
}

/** A revision without its body, as listed in a page history. */
@example(#{
  id: "r1b2c3d4e5f6g7h8i9j0k1l2",
  parentId: "r0a1b2c3d4e5f6g7h8i9j0k1",
  comment: "Add a section about supported runtimes",
  isMinor: false,
  byteSize: 4820,
  byteDiff: 312,
  author: "Alice",
  createdAt: utcDateTime.fromISO("2026-07-28T06:00:00.000Z"),
})
model RevisionSummary {
  /** Revision ID */
  id: string;

  /** The revision this was edited from (null for the first revision) */
  parentId: string | null;

  /** Edit summary */
  comment: string;

  /** Whether the editor marked it as a minor edit */
  isMinor: boolean;

  /** UTF-8 byte size of the body */
  byteSize: int32;

  /** Byte size change from the parent revision */
  byteDiff: int32;

  /** Display name of the signed-in user who saved it (null for an anonymous edit) */
  author: string | null;

  /** Creation time (ISO 8601) */
  @extension("x-transform", dateTimeTransform)
  createdAt: utcDateTime;
}

/** Revision summaries of one page (newest first) */
model RevisionSummaryList is Array<RevisionSummary>;

/** A page with its current text, rendered into blocks. */
@example(#{
  id: "p1b2c3d4e5f6g7h8i9j0k1l2",
  ns: 0,
  title: "Hono_(web_framework)",
  displayTitle: "Hono (web framework)",
  blocks: #[
    #{
      kind: "heading",
      level: 2,
      anchor: "Overview",
      inlines: #[
        #{ kind: "text", text: "Overview", target: null, exists: false }
      ],
      items: #[],
    }
  ],
  body: "== Overview ==\nHono is a small, fast web framework.",
  categories: #["Web frameworks"],
  redirectTo: null,
  latestRevision: #{
    id: "r1b2c3d4e5f6g7h8i9j0k1l2",
    parentId: "r0a1b2c3d4e5f6g7h8i9j0k1",
    comment: "Add a section about supported runtimes",
    isMinor: false,
    byteSize: 4820,
    byteDiff: 312,
    author: "Alice",
    createdAt: utcDateTime.fromISO("2026-07-28T06:00:00.000Z"),
  },
})
model Article {
  /** Page ID */
  id: string;

  /** Namespace */
  ns: int32;

  /** Normalized title (spaces as `_`) */
  title: string;

  /** Title for display (with the namespace prefix, spaces as spaces) */
  displayTitle: string;

  /** The current body, rendered */
  blocks: Block[];

  /** The current body (wikitext) */
  body: string;

  /** Categories named in the body with `[[Category:...]]` */
  categories: string[];

  /** Display title the page redirects to with `#REDIRECT [[...]]` (null when it is not a redirect) */
  redirectTo: string | null;

  /** The current revision */
  latestRevision: RevisionSummary;
}

/** One revision of a page, rendered. */
@example(#{
  summary: #{
    id: "r1b2c3d4e5f6g7h8i9j0k1l2",
    parentId: "r0a1b2c3d4e5f6g7h8i9j0k1",
    comment: "Add a section about supported runtimes",
    isMinor: false,
    byteSize: 4820,
    byteDiff: 312,
    author: "Alice",
    createdAt: utcDateTime.fromISO("2026-07-28T06:00:00.000Z"),
  },
  pageId: "p1b2c3d4e5f6g7h8i9j0k1l2",
  ns: 0,
  title: "Hono_(web_framework)",
  displayTitle: "Hono (web framework)",
  blocks: #[
    #{
      kind: "paragraph",
      level: 0,
      anchor: "",
      inlines: #[
        #{
          kind: "text",
          text: "Hono is a small, fast web framework.",
          target: null,
          exists: false,
        }
      ],
      items: #[],
    }
  ],
  body: "Hono is a small, fast web framework.",
  isLatest: true,
})
model Revision {
  /** The revision's metadata */
  summary: RevisionSummary;

  /** The page this revision belongs to */
  pageId: string;

  /** Namespace of the page */
  ns: int32;

  /** Normalized title of the page */
  title: string;

  /** Title of the page for display */
  displayTitle: string;

  /** The revision's body, rendered */
  blocks: Block[];

  /** The revision's body (wikitext) */
  body: string;

  /** Whether this is the page's current revision */
  isLatest: boolean;
}

/** A page as listed in the page index. */
@example(#{
  id: "p1b2c3d4e5f6g7h8i9j0k1l2",
  ns: 0,
  title: "Hono_(web_framework)",
  displayTitle: "Hono (web framework)",
  updatedAt: utcDateTime.fromISO("2026-07-28T06:00:00.000Z"),
})
model PageSummary {
  /** Page ID */
  id: string;

  /** Namespace */
  ns: int32;

  /** Normalized title (spaces as `_`) */
  title: string;

  /** Title for display */
  displayTitle: string;

  /** Time of the latest revision (ISO 8601) */
  @extension("x-transform", dateTimeTransform)
  updatedAt: utcDateTime;
}

/** Page summaries (most recently edited first) */
model PageSummaryList is Array<PageSummary>;

/** Body of a request that creates a page with its first revision. */
@example(#{
  ns: 0,
  title: "Hono (web framework)",
  body: "== Overview ==\nHono is a small, fast web framework.",
  comment: "Create the page",
  isMinor: false,
})
model PageCreate {
  /** Namespace */
  ns: namespaceNumber;

  /** Title as typed (normalized by the server) */
  title: pageTitle;

  /** Body (wikitext) */
  @maxLength(200000)
  @extension("x-error-message", "Body is required")
  @extension("x-trim", true)
  body: string;

  /** Edit summary */
  @maxLength(500)
  @extension("x-trim", true)
  comment: string;

  /** Whether this is a minor edit */
  isMinor: boolean;
}

/** Body of a request that saves an edit as a new revision. */
@example(#{
  body: "== Overview ==\nHono is a small, fast web framework built for the edge.",
  comment: "Add a section about supported runtimes",
  isMinor: false,
  baseRevisionId: "r0a1b2c3d4e5f6g7h8i9j0k1",
})
model RevisionCreate {
  /** Body (wikitext) */
  @maxLength(200000)
  @extension("x-error-message", "Body is required")
  @extension("x-trim", true)
  body: string;

  /** Edit summary */
  @maxLength(500)
  @extension("x-trim", true)
  comment: string;

  /** Whether this is a minor edit */
  isMinor: boolean;

  /** The revision the edit started from; the save conflicts if the page has moved on */
  baseRevisionId: revisionId;
}

/** Created: the new page */
model ArticleCreatedResponse {
  @statusCode statusCode: 201;
  @body body: Article;
}

/** OK */
model ArticleResponse {
  @statusCode statusCode: 200;
  @body body: Article;
}

/** OK */
model RevisionResponse {
  @statusCode statusCode: 200;
  @body body: Revision;
}

/** OK */
model RevisionListResponse {
  @statusCode statusCode: 200;
  @body body: RevisionSummaryList;
}

/** OK */
model PageListResponse {
  @statusCode statusCode: 200;
  @body body: PageSummaryList;
}

/** Field error. */
@example(#{ field: "title", message: "Title is required" })
model FieldError {
  /** Dot-separated path of the field the error occurred on */
  field: string;

  /** Error message */
  message: string;
}

/** RFC 9457 Problem Details for a not found response. */
@example(#{
  type: "/problems/not-found",
  title: "Not Found",
  status: 404,
  detail: "Page not found.",
  instance: "/api/pages/p1b2c3d4e5f6g7h8i9j0k1l2",
})
model NotFoundProblem {
  /** Problem type identifier (relative URI reference, resolved against the API base URI) */
  type: "/problems/not-found";

  /** Short, human-readable summary of the problem type */
  title: "Not Found";

  /** HTTP status code, restated in the body per RFC 9457 */
  status: 404;

  /** Human-readable explanation specific to this occurrence */
  detail: string;

  /** URI reference identifying this occurrence (the request path) */
  instance: string;
}

/** 404 Not Found (`application/problem+json`) */
@error
model NotFoundProblemResponse {
  @statusCode statusCode: 404;
  @header contentType: "application/problem+json";
  @body body: NotFoundProblem;
}

/** RFC 9457 Problem Details for a conflict response. */
@example(#{
  type: "/problems/conflict",
  title: "Conflict",
  status: 409,
  detail: "The page was edited by someone else since you started editing.",
  instance: "/api/pages/p1b2c3d4e5f6g7h8i9j0k1l2",
})
model ConflictProblem {
  /** Problem type identifier (relative URI reference, resolved against the API base URI) */
  type: "/problems/conflict";

  /** Short, human-readable summary of the problem type */
  title: "Conflict";

  /** HTTP status code, restated in the body per RFC 9457 */
  status: 409;

  /** Human-readable explanation specific to this occurrence */
  detail: string;

  /** URI reference identifying this occurrence (the request path) */
  instance: string;
}

/** 409 Conflict (`application/problem+json`) */
@error
model ConflictProblemResponse {
  @statusCode statusCode: 409;
  @header contentType: "application/problem+json";
  @body body: ConflictProblem;
}

/**
 * RFC 9457 Problem Details for a request that failed validation.
 * `errors` is an extension member — RFC 9457 §3.2 lets a problem type add its own.
 */
@example(#{
  type: "/problems/validation-failed",
  title: "Validation Failed",
  status: 422,
  detail: "The request failed validation. See `errors` for the offending fields.",
  instance: "/api/pages",
  errors: #[#{ field: "title", message: "Title is required" }],
})
model ValidationProblem {
  /** Problem type identifier (relative URI reference, resolved against the API base URI) */
  type: "/problems/validation-failed";

  /** Short, human-readable summary of the problem type */
  title: "Validation Failed";

  /** HTTP status code, restated in the body per RFC 9457 */
  status: 422;

  /** Human-readable explanation specific to this occurrence */
  detail: string;

  /** URI reference identifying this occurrence (the request path) */
  instance: string;

  /** Extension member: one entry per field that failed validation */
  errors: FieldError[];
}

/** 422 Validation Failed (`application/problem+json`) */
@error
model ValidationProblemResponse {
  @statusCode statusCode: 422;
  @header contentType: "application/problem+json";
  @body body: ValidationProblem;
}

/** RFC 9457 Problem Details for an internal server error response. */
@example(#{
  type: "/problems/internal-server-error",
  title: "Internal Server Error",
  status: 500,
  detail: "An unexpected error occurred.",
  instance: "/api/pages",
})
model InternalServerProblem {
  /** Problem type identifier (relative URI reference, resolved against the API base URI) */
  type: "/problems/internal-server-error";

  /** Short, human-readable summary of the problem type */
  title: "Internal Server Error";

  /** HTTP status code, restated in the body per RFC 9457 */
  status: 500;

  /** Human-readable explanation specific to this occurrence */
  detail: string;

  /** URI reference identifying this occurrence (the request path) */
  instance: string;
}

/** 500 Internal Server Error (`application/problem+json`), returned by app.onError */
@error
model InternalServerProblemResponse {
  @statusCode statusCode: 500;
  @header contentType: "application/problem+json";
  @body body: InternalServerProblem;
}

/** RFC 9457 Problem Details for a service unavailable response. */
@example(#{
  type: "/problems/service-unavailable",
  title: "Service Unavailable",
  status: 503,
  detail: "The service is temporarily unavailable. Please retry.",
  instance: "/api/pages",
})
model ServiceUnavailableProblem {
  /** Problem type identifier (relative URI reference, resolved against the API base URI) */
  type: "/problems/service-unavailable";

  /** Short, human-readable summary of the problem type */
  title: "Service Unavailable";

  /** HTTP status code, restated in the body per RFC 9457 */
  status: 503;

  /** Human-readable explanation specific to this occurrence */
  detail: string;

  /** URI reference identifying this occurrence (the request path) */
  instance: string;
}

/** 503 Service Unavailable (`application/problem+json`): D1 failed */
@error
model ServiceUnavailableProblemResponse {
  @statusCode statusCode: 503;
  @header contentType: "application/problem+json";
  @body body: ServiceUnavailableProblem;
}

@route("/pages")
@tag("pages")
@useAuth(NoAuth | SessionCookieAuth)
namespace Pages {
  /** Read pages, most recently edited first. */
  @get
  @summary("Page list")
  @operationId("readPages")
  op list(
    /** Only pages in this namespace (all namespaces when omitted) */
    @query ns?: namespaceNumber,

    /** Page number, from 1 */
    @query page: page,

    /** Rows per page */
    @query rows: rows,
  ):
    | PageListResponse
    | ValidationProblemResponse
    | InternalServerProblemResponse
    | ServiceUnavailableProblemResponse;

  /** Create a page with its first revision. */
  @post
  @summary("Create a page")
  @operationId("createPage")
  op create(@body body: PageCreate):
    | ArticleCreatedResponse
    | ConflictProblemResponse
    | ValidationProblemResponse
    | InternalServerProblemResponse
    | ServiceUnavailableProblemResponse;

  /** Read a page by its title. */
  @route("/lookup")
  @get
  @summary("Resolve a page by title")
  @operationId("readPageByTitle")
  op lookup(
    /** Namespace used when the title has no namespace prefix */
    @query ns: namespaceNumber,

    /** Title as typed; it is normalized the same way it was created */
    @query title: pageTitle,
  ):
    | ArticleResponse
    | NotFoundProblemResponse
    | ValidationProblemResponse
    | InternalServerProblemResponse
    | ServiceUnavailableProblemResponse;

  /** Read a page. */
  @route("/{id}")
  @get
  @summary("Get a page")
  @operationId("readPage")
  op read(
    /** Page ID */
    @path id: pageId,
  ):
    | ArticleResponse
    | NotFoundProblemResponse
    | ValidationProblemResponse
    | InternalServerProblemResponse
    | ServiceUnavailableProblemResponse;

  /** Save an edit as a new revision. */
  @route("/{id}")
  @put
  @summary("Save an edit")
  @operationId("updatePage")
  op update(
    /** Page ID */
    @path id: pageId,

    @body body: RevisionCreate,
  ):
    | ArticleResponse
    | NotFoundProblemResponse
    | ConflictProblemResponse
    | ValidationProblemResponse
    | InternalServerProblemResponse
    | ServiceUnavailableProblemResponse;

  /** Read a page's revisions, newest first. */
  @route("/{id}/revisions")
  @get
  @summary("Page history")
  @operationId("readRevisions")
  op revisions(
    /** Page ID */
    @path id: pageId,

    /** Page number, from 1 */
    @query page: page,

    /** Rows per page */
    @query rows: rows,
  ):
    | RevisionListResponse
    | NotFoundProblemResponse
    | ValidationProblemResponse
    | InternalServerProblemResponse
    | ServiceUnavailableProblemResponse;
}

@route("/revisions")
@tag("revisions")
@useAuth(NoAuth | SessionCookieAuth)
namespace Revisions {
  /** Read a revision. */
  @route("/{id}")
  @get
  @summary("Get a revision")
  @operationId("readRevision")
  op read(
    /** Revision ID */
    @path id: revisionId,
  ):
    | RevisionResponse
    | NotFoundProblemResponse
    | ValidationProblemResponse
    | InternalServerProblemResponse
    | ServiceUnavailableProblemResponse;
}
