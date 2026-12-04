<h1 id="nakita628-wikipedia-tailwind-effect-api">nakita628-wikipedia-tailwind-effect API v1.0.0</h1>

> Scroll down for code samples, example requests and responses. Select a language for code samples from the tabs above or the mobile navigation menu.

# Authentication

* API Key (SessionCookieAuth)
    - Parameter Name: **__Secure-better-auth.session_token**, in: cookie. Better Auth's session cookie. Signing in is optional, as on Wikipedia: anonymous requests are
served too, and a signed-in edit records its author. Signing in itself goes through Better
Auth's own `/api/auth/*` endpoints, which are outside this contract.

The name is the production one: a deployed build sets `Secure` cookies, which Better Auth names
with the `__Secure-` prefix. `pnpm dev` (plain http) uses `better-auth.session_token`.

<h1 id="nakita628-wikipedia-tailwind-effect-api-pages">pages</h1>

## Page list

<a id="opIdreadPages"></a>

> Code samples

```bash
curl 'http://localhost:8787/api/pages?page=1&rows=1' \
  -H 'Accept: application/json'
```

`GET /pages`

Read pages, most recently edited first.

<h3 id="page-list-parameters">Parameters</h3>

|Name|In|Type|Required|Description|
|---|---|---|---|---|
|ns|query|[namespaceNumber](#schemanamespacenumber)|false|Only pages in this namespace (all namespaces when omitted)|
|page|query|[page](#schemapage)|true|Page number, from 1|
|rows|query|[rows](#schemarows)|true|Rows per page|

> Example responses

> 200 Response

```json
[
  {
    "id": "p1b2c3d4e5f6g7h8i9j0k1l2",
    "ns": 0,
    "title": "Hono_(web_framework)",
    "displayTitle": "Hono (web framework)",
    "updatedAt": "2026-07-28T06:00:00.000Z"
  }
]
```

> 422 Response

```json
{
  "type": "/problems/validation-failed",
  "title": "Validation Failed",
  "status": 422,
  "detail": "The request failed validation. See `errors` for the offending fields.",
  "instance": "/api/pages",
  "errors": [
    {
      "field": "title",
      "message": "Title is required"
    }
  ]
}
```

> 500 Response

```json
{
  "type": "/problems/internal-server-error",
  "title": "Internal Server Error",
  "status": 500,
  "detail": "An unexpected error occurred.",
  "instance": "/api/pages"
}
```

> 503 Response

```json
{
  "type": "/problems/service-unavailable",
  "title": "Service Unavailable",
  "status": 503,
  "detail": "The service is temporarily unavailable. Please retry.",
  "instance": "/api/pages"
}
```

<h3 id="page-list-responses">Responses</h3>

|Status|Meaning|Description|Schema|
|---|---|---|---|
|200|OK|OK|[PageSummaryList](#schemapagesummarylist)|
|422|Unprocessable Entity|422 Validation Failed (`application/problem+json`)|[ValidationProblem](#schemavalidationproblem)|
|500|Internal Server Error|500 Internal Server Error (`application/problem+json`), returned by app.onError|[InternalServerProblem](#schemainternalserverproblem)|
|503|Service Unavailable|503 Service Unavailable (`application/problem+json`): D1 failed|[ServiceUnavailableProblem](#schemaserviceunavailableproblem)|

<aside class="warning">
Authentication is optional for this operation. To authenticate, use one of the following methods:
SessionCookieAuth
</aside>

## Create a page

<a id="opIdcreatePage"></a>

> Code samples

```bash
curl http://localhost:8787/api/pages \
  -X POST \
  -H 'Content-Type: application/json' \
  -H 'Accept: application/json' \
  -d '{
    "ns": 0,
    "title": "Hono (web framework)",
    "body": "== Overview ==\nHono is a small, fast web framework.",
    "comment": "Create the page",
    "isMinor": false
  }'
```

`POST /pages`

Create a page with its first revision.

> Body parameter

```json
{
  "ns": 0,
  "title": "Hono (web framework)",
  "body": "== Overview ==\nHono is a small, fast web framework.",
  "comment": "Create the page",
  "isMinor": false
}
```

<h3 id="create-a-page-parameters">Parameters</h3>

|Name|In|Type|Required|Description|
|---|---|---|---|---|
|body|body|[PageCreate](#schemapagecreate)|true|none|
|» ns|body|object|true|Namespace|
|» title|body|object|true|Title as typed (normalized by the server)|
|» body|body|string|true|Body (wikitext)|
|» comment|body|string|true|Edit summary|
|» isMinor|body|boolean|true|Whether this is a minor edit|

> Example responses

> 201 Response

```json
{
  "id": "p1b2c3d4e5f6g7h8i9j0k1l2",
  "ns": 0,
  "title": "Hono_(web_framework)",
  "displayTitle": "Hono (web framework)",
  "blocks": [
    {
      "kind": "heading",
      "level": 2,
      "anchor": "Overview",
      "inlines": [
        {
          "kind": "text",
          "text": "Overview",
          "target": null,
          "exists": false
        }
      ],
      "items": []
    }
  ],
  "body": "== Overview ==\nHono is a small, fast web framework.",
  "categories": [
    "Web frameworks"
  ],
  "redirectTo": null,
  "latestRevision": {
    "id": "r1b2c3d4e5f6g7h8i9j0k1l2",
    "parentId": "r0a1b2c3d4e5f6g7h8i9j0k1",
    "comment": "Add a section about supported runtimes",
    "isMinor": false,
    "byteSize": 4820,
    "byteDiff": 312,
    "author": "Alice",
    "createdAt": "2026-07-28T06:00:00.000Z"
  }
}
```

> 409 Response

```json
{
  "type": "/problems/conflict",
  "title": "Conflict",
  "status": 409,
  "detail": "The page was edited by someone else since you started editing.",
  "instance": "/api/pages/p1b2c3d4e5f6g7h8i9j0k1l2"
}
```

> 422 Response

```json
{
  "type": "/problems/validation-failed",
  "title": "Validation Failed",
  "status": 422,
  "detail": "The request failed validation. See `errors` for the offending fields.",
  "instance": "/api/pages",
  "errors": [
    {
      "field": "title",
      "message": "Title is required"
    }
  ]
}
```

> 500 Response

```json
{
  "type": "/problems/internal-server-error",
  "title": "Internal Server Error",
  "status": 500,
  "detail": "An unexpected error occurred.",
  "instance": "/api/pages"
}
```

> 503 Response

```json
{
  "type": "/problems/service-unavailable",
  "title": "Service Unavailable",
  "status": 503,
  "detail": "The service is temporarily unavailable. Please retry.",
  "instance": "/api/pages"
}
```

<h3 id="create-a-page-responses">Responses</h3>

|Status|Meaning|Description|Schema|
|---|---|---|---|
|201|Created|Created: the new page|[Article](#schemaarticle)|
|409|Conflict|409 Conflict (`application/problem+json`)|[ConflictProblem](#schemaconflictproblem)|
|422|Unprocessable Entity|422 Validation Failed (`application/problem+json`)|[ValidationProblem](#schemavalidationproblem)|
|500|Internal Server Error|500 Internal Server Error (`application/problem+json`), returned by app.onError|[InternalServerProblem](#schemainternalserverproblem)|
|503|Service Unavailable|503 Service Unavailable (`application/problem+json`): D1 failed|[ServiceUnavailableProblem](#schemaserviceunavailableproblem)|

<aside class="warning">
Authentication is optional for this operation. To authenticate, use one of the following methods:
SessionCookieAuth
</aside>

## Resolve a page by title

<a id="opIdreadPageByTitle"></a>

> Code samples

```bash
curl 'http://localhost:8787/api/pages/lookup?ns=0&title=string' \
  -H 'Accept: application/json'
```

`GET /pages/lookup`

Read a page by its title.

<h3 id="resolve-a-page-by-title-parameters">Parameters</h3>

|Name|In|Type|Required|Description|
|---|---|---|---|---|
|ns|query|[namespaceNumber](#schemanamespacenumber)|true|Namespace used when the title has no namespace prefix|
|title|query|[pageTitle](#schemapagetitle)|true|Title as typed; it is normalized the same way it was created|

> Example responses

> 200 Response

```json
{
  "id": "p1b2c3d4e5f6g7h8i9j0k1l2",
  "ns": 0,
  "title": "Hono_(web_framework)",
  "displayTitle": "Hono (web framework)",
  "blocks": [
    {
      "kind": "heading",
      "level": 2,
      "anchor": "Overview",
      "inlines": [
        {
          "kind": "text",
          "text": "Overview",
          "target": null,
          "exists": false
        }
      ],
      "items": []
    }
  ],
  "body": "== Overview ==\nHono is a small, fast web framework.",
  "categories": [
    "Web frameworks"
  ],
  "redirectTo": null,
  "latestRevision": {
    "id": "r1b2c3d4e5f6g7h8i9j0k1l2",
    "parentId": "r0a1b2c3d4e5f6g7h8i9j0k1",
    "comment": "Add a section about supported runtimes",
    "isMinor": false,
    "byteSize": 4820,
    "byteDiff": 312,
    "author": "Alice",
    "createdAt": "2026-07-28T06:00:00.000Z"
  }
}
```

> 404 Response

```json
{
  "type": "/problems/not-found",
  "title": "Not Found",
  "status": 404,
  "detail": "Page not found.",
  "instance": "/api/pages/p1b2c3d4e5f6g7h8i9j0k1l2"
}
```

> 422 Response

```json
{
  "type": "/problems/validation-failed",
  "title": "Validation Failed",
  "status": 422,
  "detail": "The request failed validation. See `errors` for the offending fields.",
  "instance": "/api/pages",
  "errors": [
    {
      "field": "title",
      "message": "Title is required"
    }
  ]
}
```

> 500 Response

```json
{
  "type": "/problems/internal-server-error",
  "title": "Internal Server Error",
  "status": 500,
  "detail": "An unexpected error occurred.",
  "instance": "/api/pages"
}
```

> 503 Response

```json
{
  "type": "/problems/service-unavailable",
  "title": "Service Unavailable",
  "status": 503,
  "detail": "The service is temporarily unavailable. Please retry.",
  "instance": "/api/pages"
}
```

<h3 id="resolve-a-page-by-title-responses">Responses</h3>

|Status|Meaning|Description|Schema|
|---|---|---|---|
|200|OK|OK|[Article](#schemaarticle)|
|404|Not Found|404 Not Found (`application/problem+json`)|[NotFoundProblem](#schemanotfoundproblem)|
|422|Unprocessable Entity|422 Validation Failed (`application/problem+json`)|[ValidationProblem](#schemavalidationproblem)|
|500|Internal Server Error|500 Internal Server Error (`application/problem+json`), returned by app.onError|[InternalServerProblem](#schemainternalserverproblem)|
|503|Service Unavailable|503 Service Unavailable (`application/problem+json`): D1 failed|[ServiceUnavailableProblem](#schemaserviceunavailableproblem)|

<aside class="warning">
Authentication is optional for this operation. To authenticate, use one of the following methods:
SessionCookieAuth
</aside>

## Get a page

<a id="opIdreadPage"></a>

> Code samples

```bash
curl http://localhost:8787/api/pages/string \
  -H 'Accept: application/json'
```

`GET /pages/{id}`

Read a page.

<h3 id="get-a-page-parameters">Parameters</h3>

|Name|In|Type|Required|Description|
|---|---|---|---|---|
|id|path|[pageId](#schemapageid)|true|Page ID|

> Example responses

> 200 Response

```json
{
  "id": "p1b2c3d4e5f6g7h8i9j0k1l2",
  "ns": 0,
  "title": "Hono_(web_framework)",
  "displayTitle": "Hono (web framework)",
  "blocks": [
    {
      "kind": "heading",
      "level": 2,
      "anchor": "Overview",
      "inlines": [
        {
          "kind": "text",
          "text": "Overview",
          "target": null,
          "exists": false
        }
      ],
      "items": []
    }
  ],
  "body": "== Overview ==\nHono is a small, fast web framework.",
  "categories": [
    "Web frameworks"
  ],
  "redirectTo": null,
  "latestRevision": {
    "id": "r1b2c3d4e5f6g7h8i9j0k1l2",
    "parentId": "r0a1b2c3d4e5f6g7h8i9j0k1",
    "comment": "Add a section about supported runtimes",
    "isMinor": false,
    "byteSize": 4820,
    "byteDiff": 312,
    "author": "Alice",
    "createdAt": "2026-07-28T06:00:00.000Z"
  }
}
```

> 404 Response

```json
{
  "type": "/problems/not-found",
  "title": "Not Found",
  "status": 404,
  "detail": "Page not found.",
  "instance": "/api/pages/p1b2c3d4e5f6g7h8i9j0k1l2"
}
```

> 422 Response

```json
{
  "type": "/problems/validation-failed",
  "title": "Validation Failed",
  "status": 422,
  "detail": "The request failed validation. See `errors` for the offending fields.",
  "instance": "/api/pages",
  "errors": [
    {
      "field": "title",
      "message": "Title is required"
    }
  ]
}
```

> 500 Response

```json
{
  "type": "/problems/internal-server-error",
  "title": "Internal Server Error",
  "status": 500,
  "detail": "An unexpected error occurred.",
  "instance": "/api/pages"
}
```

> 503 Response

```json
{
  "type": "/problems/service-unavailable",
  "title": "Service Unavailable",
  "status": 503,
  "detail": "The service is temporarily unavailable. Please retry.",
  "instance": "/api/pages"
}
```

<h3 id="get-a-page-responses">Responses</h3>

|Status|Meaning|Description|Schema|
|---|---|---|---|
|200|OK|OK|[Article](#schemaarticle)|
|404|Not Found|404 Not Found (`application/problem+json`)|[NotFoundProblem](#schemanotfoundproblem)|
|422|Unprocessable Entity|422 Validation Failed (`application/problem+json`)|[ValidationProblem](#schemavalidationproblem)|
|500|Internal Server Error|500 Internal Server Error (`application/problem+json`), returned by app.onError|[InternalServerProblem](#schemainternalserverproblem)|
|503|Service Unavailable|503 Service Unavailable (`application/problem+json`): D1 failed|[ServiceUnavailableProblem](#schemaserviceunavailableproblem)|

<aside class="warning">
Authentication is optional for this operation. To authenticate, use one of the following methods:
SessionCookieAuth
</aside>

## Save an edit

<a id="opIdupdatePage"></a>

> Code samples

```bash
curl http://localhost:8787/api/pages/string \
  -X PUT \
  -H 'Content-Type: application/json' \
  -H 'Accept: application/json' \
  -d '{
    "body": "== Overview ==\nHono is a small, fast web framework built for the edge.",
    "comment": "Add a section about supported runtimes",
    "isMinor": false,
    "baseRevisionId": "r0a1b2c3d4e5f6g7h8i9j0k1"
  }'
```

`PUT /pages/{id}`

Save an edit as a new revision.

> Body parameter

```json
{
  "body": "== Overview ==\nHono is a small, fast web framework built for the edge.",
  "comment": "Add a section about supported runtimes",
  "isMinor": false,
  "baseRevisionId": "r0a1b2c3d4e5f6g7h8i9j0k1"
}
```

<h3 id="save-an-edit-parameters">Parameters</h3>

|Name|In|Type|Required|Description|
|---|---|---|---|---|
|id|path|[pageId](#schemapageid)|true|Page ID|
|body|body|[RevisionCreate](#schemarevisioncreate)|true|none|
|» body|body|string|true|Body (wikitext)|
|» comment|body|string|true|Edit summary|
|» isMinor|body|boolean|true|Whether this is a minor edit|
|» baseRevisionId|body|object|true|The revision the edit started from; the save conflicts if the page has moved on|

> Example responses

> 200 Response

```json
{
  "id": "p1b2c3d4e5f6g7h8i9j0k1l2",
  "ns": 0,
  "title": "Hono_(web_framework)",
  "displayTitle": "Hono (web framework)",
  "blocks": [
    {
      "kind": "heading",
      "level": 2,
      "anchor": "Overview",
      "inlines": [
        {
          "kind": "text",
          "text": "Overview",
          "target": null,
          "exists": false
        }
      ],
      "items": []
    }
  ],
  "body": "== Overview ==\nHono is a small, fast web framework.",
  "categories": [
    "Web frameworks"
  ],
  "redirectTo": null,
  "latestRevision": {
    "id": "r1b2c3d4e5f6g7h8i9j0k1l2",
    "parentId": "r0a1b2c3d4e5f6g7h8i9j0k1",
    "comment": "Add a section about supported runtimes",
    "isMinor": false,
    "byteSize": 4820,
    "byteDiff": 312,
    "author": "Alice",
    "createdAt": "2026-07-28T06:00:00.000Z"
  }
}
```

> 404 Response

```json
{
  "type": "/problems/not-found",
  "title": "Not Found",
  "status": 404,
  "detail": "Page not found.",
  "instance": "/api/pages/p1b2c3d4e5f6g7h8i9j0k1l2"
}
```

> 409 Response

```json
{
  "type": "/problems/conflict",
  "title": "Conflict",
  "status": 409,
  "detail": "The page was edited by someone else since you started editing.",
  "instance": "/api/pages/p1b2c3d4e5f6g7h8i9j0k1l2"
}
```

> 422 Response

```json
{
  "type": "/problems/validation-failed",
  "title": "Validation Failed",
  "status": 422,
  "detail": "The request failed validation. See `errors` for the offending fields.",
  "instance": "/api/pages",
  "errors": [
    {
      "field": "title",
      "message": "Title is required"
    }
  ]
}
```

> 500 Response

```json
{
  "type": "/problems/internal-server-error",
  "title": "Internal Server Error",
  "status": 500,
  "detail": "An unexpected error occurred.",
  "instance": "/api/pages"
}
```

> 503 Response

```json
{
  "type": "/problems/service-unavailable",
  "title": "Service Unavailable",
  "status": 503,
  "detail": "The service is temporarily unavailable. Please retry.",
  "instance": "/api/pages"
}
```

<h3 id="save-an-edit-responses">Responses</h3>

|Status|Meaning|Description|Schema|
|---|---|---|---|
|200|OK|OK|[Article](#schemaarticle)|
|404|Not Found|404 Not Found (`application/problem+json`)|[NotFoundProblem](#schemanotfoundproblem)|
|409|Conflict|409 Conflict (`application/problem+json`)|[ConflictProblem](#schemaconflictproblem)|
|422|Unprocessable Entity|422 Validation Failed (`application/problem+json`)|[ValidationProblem](#schemavalidationproblem)|
|500|Internal Server Error|500 Internal Server Error (`application/problem+json`), returned by app.onError|[InternalServerProblem](#schemainternalserverproblem)|
|503|Service Unavailable|503 Service Unavailable (`application/problem+json`): D1 failed|[ServiceUnavailableProblem](#schemaserviceunavailableproblem)|

<aside class="warning">
Authentication is optional for this operation. To authenticate, use one of the following methods:
SessionCookieAuth
</aside>

## Page history

<a id="opIdreadRevisions"></a>

> Code samples

```bash
curl 'http://localhost:8787/api/pages/string/revisions?page=1&rows=1' \
  -H 'Accept: application/json'
```

`GET /pages/{id}/revisions`

Read a page's revisions, newest first.

<h3 id="page-history-parameters">Parameters</h3>

|Name|In|Type|Required|Description|
|---|---|---|---|---|
|id|path|[pageId](#schemapageid)|true|Page ID|
|page|query|[page](#schemapage)|true|Page number, from 1|
|rows|query|[rows](#schemarows)|true|Rows per page|

> Example responses

> 200 Response

```json
[
  {
    "id": "r1b2c3d4e5f6g7h8i9j0k1l2",
    "parentId": "r0a1b2c3d4e5f6g7h8i9j0k1",
    "comment": "Add a section about supported runtimes",
    "isMinor": false,
    "byteSize": 4820,
    "byteDiff": 312,
    "author": "Alice",
    "createdAt": "2026-07-28T06:00:00.000Z"
  }
]
```

> 404 Response

```json
{
  "type": "/problems/not-found",
  "title": "Not Found",
  "status": 404,
  "detail": "Page not found.",
  "instance": "/api/pages/p1b2c3d4e5f6g7h8i9j0k1l2"
}
```

> 422 Response

```json
{
  "type": "/problems/validation-failed",
  "title": "Validation Failed",
  "status": 422,
  "detail": "The request failed validation. See `errors` for the offending fields.",
  "instance": "/api/pages",
  "errors": [
    {
      "field": "title",
      "message": "Title is required"
    }
  ]
}
```

> 500 Response

```json
{
  "type": "/problems/internal-server-error",
  "title": "Internal Server Error",
  "status": 500,
  "detail": "An unexpected error occurred.",
  "instance": "/api/pages"
}
```

> 503 Response

```json
{
  "type": "/problems/service-unavailable",
  "title": "Service Unavailable",
  "status": 503,
  "detail": "The service is temporarily unavailable. Please retry.",
  "instance": "/api/pages"
}
```

<h3 id="page-history-responses">Responses</h3>

|Status|Meaning|Description|Schema|
|---|---|---|---|
|200|OK|OK|[RevisionSummaryList](#schemarevisionsummarylist)|
|404|Not Found|404 Not Found (`application/problem+json`)|[NotFoundProblem](#schemanotfoundproblem)|
|422|Unprocessable Entity|422 Validation Failed (`application/problem+json`)|[ValidationProblem](#schemavalidationproblem)|
|500|Internal Server Error|500 Internal Server Error (`application/problem+json`), returned by app.onError|[InternalServerProblem](#schemainternalserverproblem)|
|503|Service Unavailable|503 Service Unavailable (`application/problem+json`): D1 failed|[ServiceUnavailableProblem](#schemaserviceunavailableproblem)|

<aside class="warning">
Authentication is optional for this operation. To authenticate, use one of the following methods:
SessionCookieAuth
</aside>

<h1 id="nakita628-wikipedia-tailwind-effect-api-revisions">revisions</h1>

## Get a revision

<a id="opIdreadRevision"></a>

> Code samples

```bash
curl http://localhost:8787/api/revisions/string \
  -H 'Accept: application/json'
```

`GET /revisions/{id}`

Read a revision.

<h3 id="get-a-revision-parameters">Parameters</h3>

|Name|In|Type|Required|Description|
|---|---|---|---|---|
|id|path|[revisionId](#schemarevisionid)|true|Revision ID|

> Example responses

> 200 Response

```json
{
  "summary": {
    "id": "r1b2c3d4e5f6g7h8i9j0k1l2",
    "parentId": "r0a1b2c3d4e5f6g7h8i9j0k1",
    "comment": "Add a section about supported runtimes",
    "isMinor": false,
    "byteSize": 4820,
    "byteDiff": 312,
    "author": "Alice",
    "createdAt": "2026-07-28T06:00:00.000Z"
  },
  "pageId": "p1b2c3d4e5f6g7h8i9j0k1l2",
  "ns": 0,
  "title": "Hono_(web_framework)",
  "displayTitle": "Hono (web framework)",
  "blocks": [
    {
      "kind": "paragraph",
      "level": 0,
      "anchor": "",
      "inlines": [
        {
          "kind": "text",
          "text": "Hono is a small, fast web framework.",
          "target": null,
          "exists": false
        }
      ],
      "items": []
    }
  ],
  "body": "Hono is a small, fast web framework.",
  "isLatest": true
}
```

> 404 Response

```json
{
  "type": "/problems/not-found",
  "title": "Not Found",
  "status": 404,
  "detail": "Page not found.",
  "instance": "/api/pages/p1b2c3d4e5f6g7h8i9j0k1l2"
}
```

> 422 Response

```json
{
  "type": "/problems/validation-failed",
  "title": "Validation Failed",
  "status": 422,
  "detail": "The request failed validation. See `errors` for the offending fields.",
  "instance": "/api/pages",
  "errors": [
    {
      "field": "title",
      "message": "Title is required"
    }
  ]
}
```

> 500 Response

```json
{
  "type": "/problems/internal-server-error",
  "title": "Internal Server Error",
  "status": 500,
  "detail": "An unexpected error occurred.",
  "instance": "/api/pages"
}
```

> 503 Response

```json
{
  "type": "/problems/service-unavailable",
  "title": "Service Unavailable",
  "status": 503,
  "detail": "The service is temporarily unavailable. Please retry.",
  "instance": "/api/pages"
}
```

<h3 id="get-a-revision-responses">Responses</h3>

|Status|Meaning|Description|Schema|
|---|---|---|---|
|200|OK|OK|[Revision](#schemarevision)|
|404|Not Found|404 Not Found (`application/problem+json`)|[NotFoundProblem](#schemanotfoundproblem)|
|422|Unprocessable Entity|422 Validation Failed (`application/problem+json`)|[ValidationProblem](#schemavalidationproblem)|
|500|Internal Server Error|500 Internal Server Error (`application/problem+json`), returned by app.onError|[InternalServerProblem](#schemainternalserverproblem)|
|503|Service Unavailable|503 Service Unavailable (`application/problem+json`): D1 failed|[ServiceUnavailableProblem](#schemaserviceunavailableproblem)|

<aside class="warning">
Authentication is optional for this operation. To authenticate, use one of the following methods:
SessionCookieAuth
</aside>

# Schemas

<h2 id="tocS_namespaceNumber">namespaceNumber</h2>
<!-- backwards compatibility -->
<a id="schemanamespacenumber"></a>
<a id="schema_namespaceNumber"></a>
<a id="tocSnamespacenumber"></a>
<a id="tocsnamespacenumber"></a>

```json
0
```

Namespace (0 = article, 1 = talk, ...).

<h2 id="tocS_page">page</h2>
<!-- backwards compatibility -->
<a id="schemapage"></a>
<a id="schema_page"></a>
<a id="tocSpage"></a>
<a id="tocspage"></a>

```json
1
```

Page number (1 or greater).

<h2 id="tocS_rows">rows</h2>
<!-- backwards compatibility -->
<a id="schemarows"></a>
<a id="schema_rows"></a>
<a id="tocSrows"></a>
<a id="tocsrows"></a>

```json
1
```

Rows per page (1-100).

<h2 id="tocS_PageSummary">PageSummary</h2>
<!-- backwards compatibility -->
<a id="schemapagesummary"></a>
<a id="schema_PageSummary"></a>
<a id="tocSpagesummary"></a>
<a id="tocspagesummary"></a>

```json
{
  "id": "p1b2c3d4e5f6g7h8i9j0k1l2",
  "ns": 0,
  "title": "Hono_(web_framework)",
  "displayTitle": "Hono (web framework)",
  "updatedAt": "2026-07-28T06:00:00.000Z"
}
```

A page as listed in the page index.

### Properties

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|id|string|true|none|Page ID|
|ns|integer(int32)|true|none|Namespace|
|title|string|true|none|Normalized title (spaces as `_`)|
|displayTitle|string|true|none|Title for display|
|updatedAt|string(date-time)|true|none|Time of the latest revision (ISO 8601)|

<h2 id="tocS_PageSummaryList">PageSummaryList</h2>
<!-- backwards compatibility -->
<a id="schemapagesummarylist"></a>
<a id="schema_PageSummaryList"></a>
<a id="tocSpagesummarylist"></a>
<a id="tocspagesummarylist"></a>

```json
[
  {
    "id": "p1b2c3d4e5f6g7h8i9j0k1l2",
    "ns": 0,
    "title": "Hono_(web_framework)",
    "displayTitle": "Hono (web framework)",
    "updatedAt": "2026-07-28T06:00:00.000Z"
  }
]
```

Page summaries (most recently edited first)

<h2 id="tocS_FieldError">FieldError</h2>
<!-- backwards compatibility -->
<a id="schemafielderror"></a>
<a id="schema_FieldError"></a>
<a id="tocSfielderror"></a>
<a id="tocsfielderror"></a>

```json
{
  "field": "title",
  "message": "Title is required"
}
```

Field error.

### Properties

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|field|string|true|none|Dot-separated path of the field the error occurred on|
|message|string|true|none|Error message|

<h2 id="tocS_ValidationProblem">ValidationProblem</h2>
<!-- backwards compatibility -->
<a id="schemavalidationproblem"></a>
<a id="schema_ValidationProblem"></a>
<a id="tocSvalidationproblem"></a>
<a id="tocsvalidationproblem"></a>

```json
{
  "type": "/problems/validation-failed",
  "title": "Validation Failed",
  "status": 422,
  "detail": "The request failed validation. See `errors` for the offending fields.",
  "instance": "/api/pages",
  "errors": [
    {
      "field": "title",
      "message": "Title is required"
    }
  ]
}
```

RFC 9457 Problem Details for a request that failed validation.
`errors` is an extension member — RFC 9457 §3.2 lets a problem type add its own.

### Properties

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|type|string|true|none|Problem type identifier (relative URI reference, resolved against the API base URI)|
|title|string|true|none|Short, human-readable summary of the problem type|
|status|number|true|none|HTTP status code, restated in the body per RFC 9457|
|detail|string|true|none|Human-readable explanation specific to this occurrence|
|instance|string|true|none|URI reference identifying this occurrence (the request path)|
|errors|[[FieldError](#schemafielderror)]|true|none|Extension member: one entry per field that failed validation|

#### Enumerated Values

|Property|Value|
|---|---|
|type|/problems/validation-failed|
|title|Validation Failed|
|status|422|

<h2 id="tocS_InternalServerProblem">InternalServerProblem</h2>
<!-- backwards compatibility -->
<a id="schemainternalserverproblem"></a>
<a id="schema_InternalServerProblem"></a>
<a id="tocSinternalserverproblem"></a>
<a id="tocsinternalserverproblem"></a>

```json
{
  "type": "/problems/internal-server-error",
  "title": "Internal Server Error",
  "status": 500,
  "detail": "An unexpected error occurred.",
  "instance": "/api/pages"
}
```

RFC 9457 Problem Details for an internal server error response.

### Properties

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|type|string|true|none|Problem type identifier (relative URI reference, resolved against the API base URI)|
|title|string|true|none|Short, human-readable summary of the problem type|
|status|number|true|none|HTTP status code, restated in the body per RFC 9457|
|detail|string|true|none|Human-readable explanation specific to this occurrence|
|instance|string|true|none|URI reference identifying this occurrence (the request path)|

#### Enumerated Values

|Property|Value|
|---|---|
|type|/problems/internal-server-error|
|title|Internal Server Error|
|status|500|

<h2 id="tocS_ServiceUnavailableProblem">ServiceUnavailableProblem</h2>
<!-- backwards compatibility -->
<a id="schemaserviceunavailableproblem"></a>
<a id="schema_ServiceUnavailableProblem"></a>
<a id="tocSserviceunavailableproblem"></a>
<a id="tocsserviceunavailableproblem"></a>

```json
{
  "type": "/problems/service-unavailable",
  "title": "Service Unavailable",
  "status": 503,
  "detail": "The service is temporarily unavailable. Please retry.",
  "instance": "/api/pages"
}
```

RFC 9457 Problem Details for a service unavailable response.

### Properties

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|type|string|true|none|Problem type identifier (relative URI reference, resolved against the API base URI)|
|title|string|true|none|Short, human-readable summary of the problem type|
|status|number|true|none|HTTP status code, restated in the body per RFC 9457|
|detail|string|true|none|Human-readable explanation specific to this occurrence|
|instance|string|true|none|URI reference identifying this occurrence (the request path)|

#### Enumerated Values

|Property|Value|
|---|---|
|type|/problems/service-unavailable|
|title|Service Unavailable|
|status|503|

<h2 id="tocS_Inline">Inline</h2>
<!-- backwards compatibility -->
<a id="schemainline"></a>
<a id="schema_Inline"></a>
<a id="tocSinline"></a>
<a id="tocsinline"></a>

```json
{
  "kind": "link",
  "text": "web framework",
  "target": "Web framework",
  "exists": true
}
```

An inline element of a block: text, a link or emphasis.

### Properties

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|kind|string|true|none|Which kind this is|
|text|string|true|none|Text shown to the reader|
|target|string \| null|true|none|Link target: a page title for `link`, a URL for `extlink`, null otherwise|
|exists|boolean|true|none|Whether the linked page exists (always false for anything but `link`)|

#### Enumerated Values

|Property|Value|
|---|---|
|kind|text|
|kind|link|
|kind|extlink|
|kind|bold|
|kind|italic|

<h2 id="tocS_ListItem">ListItem</h2>
<!-- backwards compatibility -->
<a id="schemalistitem"></a>
<a id="schema_ListItem"></a>
<a id="tocSlistitem"></a>
<a id="tocslistitem"></a>

```json
{
  "inlines": [
    {
      "kind": "text",
      "text": "Runs on any JavaScript runtime",
      "target": null,
      "exists": false
    }
  ]
}
```

One item of a bullet list.

### Properties

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|inlines|[[Inline](#schemainline)]|true|none|The item's inline elements|

<h2 id="tocS_Block">Block</h2>
<!-- backwards compatibility -->
<a id="schemablock"></a>
<a id="schema_Block"></a>
<a id="tocSblock"></a>
<a id="tocsblock"></a>

```json
{
  "kind": "paragraph",
  "level": 0,
  "anchor": "",
  "inlines": [
    {
      "kind": "text",
      "text": "Hono is a small, fast web framework.",
      "target": null,
      "exists": false
    }
  ],
  "items": []
}
```

A block of the rendered body: a heading, a paragraph, a bullet list or a quote.

### Properties

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|kind|string|true|none|Which kind this is|
|level|integer(int32)|true|none|Heading level (2-4); 0 for anything but a heading|
|anchor|string|true|none|Heading anchor (unique in the page); empty for anything but a heading|
|inlines|[[Inline](#schemainline)]|true|none|The block's inline elements (empty for a list)|
|items|[[ListItem](#schemalistitem)]|true|none|The list's items (empty for anything but a list)|

#### Enumerated Values

|Property|Value|
|---|---|
|kind|heading|
|kind|paragraph|
|kind|list|
|kind|quote|

<h2 id="tocS_RevisionSummary">RevisionSummary</h2>
<!-- backwards compatibility -->
<a id="schemarevisionsummary"></a>
<a id="schema_RevisionSummary"></a>
<a id="tocSrevisionsummary"></a>
<a id="tocsrevisionsummary"></a>

```json
{
  "id": "r1b2c3d4e5f6g7h8i9j0k1l2",
  "parentId": "r0a1b2c3d4e5f6g7h8i9j0k1",
  "comment": "Add a section about supported runtimes",
  "isMinor": false,
  "byteSize": 4820,
  "byteDiff": 312,
  "author": "Alice",
  "createdAt": "2026-07-28T06:00:00.000Z"
}
```

A revision without its body, as listed in a page history.

### Properties

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|id|string|true|none|Revision ID|
|parentId|string \| null|true|none|The revision this was edited from (null for the first revision)|
|comment|string|true|none|Edit summary|
|isMinor|boolean|true|none|Whether the editor marked it as a minor edit|
|byteSize|integer(int32)|true|none|UTF-8 byte size of the body|
|byteDiff|integer(int32)|true|none|Byte size change from the parent revision|
|author|string \| null|true|none|Display name of the signed-in user who saved it (null for an anonymous edit)|
|createdAt|string(date-time)|true|none|Creation time (ISO 8601)|

<h2 id="tocS_Article">Article</h2>
<!-- backwards compatibility -->
<a id="schemaarticle"></a>
<a id="schema_Article"></a>
<a id="tocSarticle"></a>
<a id="tocsarticle"></a>

```json
{
  "id": "p1b2c3d4e5f6g7h8i9j0k1l2",
  "ns": 0,
  "title": "Hono_(web_framework)",
  "displayTitle": "Hono (web framework)",
  "blocks": [
    {
      "kind": "heading",
      "level": 2,
      "anchor": "Overview",
      "inlines": [
        {
          "kind": "text",
          "text": "Overview",
          "target": null,
          "exists": false
        }
      ],
      "items": []
    }
  ],
  "body": "== Overview ==\nHono is a small, fast web framework.",
  "categories": [
    "Web frameworks"
  ],
  "redirectTo": null,
  "latestRevision": {
    "id": "r1b2c3d4e5f6g7h8i9j0k1l2",
    "parentId": "r0a1b2c3d4e5f6g7h8i9j0k1",
    "comment": "Add a section about supported runtimes",
    "isMinor": false,
    "byteSize": 4820,
    "byteDiff": 312,
    "author": "Alice",
    "createdAt": "2026-07-28T06:00:00.000Z"
  }
}
```

A page with its current text, rendered into blocks.

### Properties

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|id|string|true|none|Page ID|
|ns|integer(int32)|true|none|Namespace|
|title|string|true|none|Normalized title (spaces as `_`)|
|displayTitle|string|true|none|Title for display (with the namespace prefix, spaces as spaces)|
|blocks|[[Block](#schemablock)]|true|none|The current body, rendered|
|body|string|true|none|The current body (wikitext)|
|categories|[string]|true|none|Categories named in the body with `[[Category:...]]`|
|redirectTo|string \| null|true|none|Display title the page redirects to with `#REDIRECT [[...]]` (null when it is not a redirect)|
|latestRevision|object|true|none|The current revision|

<h2 id="tocS_ConflictProblem">ConflictProblem</h2>
<!-- backwards compatibility -->
<a id="schemaconflictproblem"></a>
<a id="schema_ConflictProblem"></a>
<a id="tocSconflictproblem"></a>
<a id="tocsconflictproblem"></a>

```json
{
  "type": "/problems/conflict",
  "title": "Conflict",
  "status": 409,
  "detail": "The page was edited by someone else since you started editing.",
  "instance": "/api/pages/p1b2c3d4e5f6g7h8i9j0k1l2"
}
```

RFC 9457 Problem Details for a conflict response.

### Properties

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|type|string|true|none|Problem type identifier (relative URI reference, resolved against the API base URI)|
|title|string|true|none|Short, human-readable summary of the problem type|
|status|number|true|none|HTTP status code, restated in the body per RFC 9457|
|detail|string|true|none|Human-readable explanation specific to this occurrence|
|instance|string|true|none|URI reference identifying this occurrence (the request path)|

#### Enumerated Values

|Property|Value|
|---|---|
|type|/problems/conflict|
|title|Conflict|
|status|409|

<h2 id="tocS_pageTitle">pageTitle</h2>
<!-- backwards compatibility -->
<a id="schemapagetitle"></a>
<a id="schema_pageTitle"></a>
<a id="tocSpagetitle"></a>
<a id="tocspagetitle"></a>

```json
"string"
```

Page title (1-255 characters).

<h2 id="tocS_PageCreate">PageCreate</h2>
<!-- backwards compatibility -->
<a id="schemapagecreate"></a>
<a id="schema_PageCreate"></a>
<a id="tocSpagecreate"></a>
<a id="tocspagecreate"></a>

```json
{
  "ns": 0,
  "title": "Hono (web framework)",
  "body": "== Overview ==\nHono is a small, fast web framework.",
  "comment": "Create the page",
  "isMinor": false
}
```

Body of a request that creates a page with its first revision.

### Properties

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|ns|object|true|none|Namespace|
|title|object|true|none|Title as typed (normalized by the server)|
|body|string|true|none|Body (wikitext)|
|comment|string|true|none|Edit summary|
|isMinor|boolean|true|none|Whether this is a minor edit|

<h2 id="tocS_NotFoundProblem">NotFoundProblem</h2>
<!-- backwards compatibility -->
<a id="schemanotfoundproblem"></a>
<a id="schema_NotFoundProblem"></a>
<a id="tocSnotfoundproblem"></a>
<a id="tocsnotfoundproblem"></a>

```json
{
  "type": "/problems/not-found",
  "title": "Not Found",
  "status": 404,
  "detail": "Page not found.",
  "instance": "/api/pages/p1b2c3d4e5f6g7h8i9j0k1l2"
}
```

RFC 9457 Problem Details for a not found response.

### Properties

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|type|string|true|none|Problem type identifier (relative URI reference, resolved against the API base URI)|
|title|string|true|none|Short, human-readable summary of the problem type|
|status|number|true|none|HTTP status code, restated in the body per RFC 9457|
|detail|string|true|none|Human-readable explanation specific to this occurrence|
|instance|string|true|none|URI reference identifying this occurrence (the request path)|

#### Enumerated Values

|Property|Value|
|---|---|
|type|/problems/not-found|
|title|Not Found|
|status|404|

<h2 id="tocS_pageId">pageId</h2>
<!-- backwards compatibility -->
<a id="schemapageid"></a>
<a id="schema_pageId"></a>
<a id="tocSpageid"></a>
<a id="tocspageid"></a>

```json
"string"
```

Page ID (server-issued cuid2, 24 alphanumeric chars).

<h2 id="tocS_revisionId">revisionId</h2>
<!-- backwards compatibility -->
<a id="schemarevisionid"></a>
<a id="schema_revisionId"></a>
<a id="tocSrevisionid"></a>
<a id="tocsrevisionid"></a>

```json
"string"
```

Revision ID (server-issued cuid2, 24 alphanumeric chars).

<h2 id="tocS_RevisionCreate">RevisionCreate</h2>
<!-- backwards compatibility -->
<a id="schemarevisioncreate"></a>
<a id="schema_RevisionCreate"></a>
<a id="tocSrevisioncreate"></a>
<a id="tocsrevisioncreate"></a>

```json
{
  "body": "== Overview ==\nHono is a small, fast web framework built for the edge.",
  "comment": "Add a section about supported runtimes",
  "isMinor": false,
  "baseRevisionId": "r0a1b2c3d4e5f6g7h8i9j0k1"
}
```

Body of a request that saves an edit as a new revision.

### Properties

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|body|string|true|none|Body (wikitext)|
|comment|string|true|none|Edit summary|
|isMinor|boolean|true|none|Whether this is a minor edit|
|baseRevisionId|object|true|none|The revision the edit started from; the save conflicts if the page has moved on|

<h2 id="tocS_RevisionSummaryList">RevisionSummaryList</h2>
<!-- backwards compatibility -->
<a id="schemarevisionsummarylist"></a>
<a id="schema_RevisionSummaryList"></a>
<a id="tocSrevisionsummarylist"></a>
<a id="tocsrevisionsummarylist"></a>

```json
[
  {
    "id": "r1b2c3d4e5f6g7h8i9j0k1l2",
    "parentId": "r0a1b2c3d4e5f6g7h8i9j0k1",
    "comment": "Add a section about supported runtimes",
    "isMinor": false,
    "byteSize": 4820,
    "byteDiff": 312,
    "author": "Alice",
    "createdAt": "2026-07-28T06:00:00.000Z"
  }
]
```

Revision summaries of one page (newest first)

<h2 id="tocS_Revision">Revision</h2>
<!-- backwards compatibility -->
<a id="schemarevision"></a>
<a id="schema_Revision"></a>
<a id="tocSrevision"></a>
<a id="tocsrevision"></a>

```json
{
  "summary": {
    "id": "r1b2c3d4e5f6g7h8i9j0k1l2",
    "parentId": "r0a1b2c3d4e5f6g7h8i9j0k1",
    "comment": "Add a section about supported runtimes",
    "isMinor": false,
    "byteSize": 4820,
    "byteDiff": 312,
    "author": "Alice",
    "createdAt": "2026-07-28T06:00:00.000Z"
  },
  "pageId": "p1b2c3d4e5f6g7h8i9j0k1l2",
  "ns": 0,
  "title": "Hono_(web_framework)",
  "displayTitle": "Hono (web framework)",
  "blocks": [
    {
      "kind": "paragraph",
      "level": 0,
      "anchor": "",
      "inlines": [
        {
          "kind": "text",
          "text": "Hono is a small, fast web framework.",
          "target": null,
          "exists": false
        }
      ],
      "items": []
    }
  ],
  "body": "Hono is a small, fast web framework.",
  "isLatest": true
}
```

One revision of a page, rendered.

### Properties

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|summary|object|true|none|The revision's metadata|
|pageId|string|true|none|The page this revision belongs to|
|ns|integer(int32)|true|none|Namespace of the page|
|title|string|true|none|Normalized title of the page|
|displayTitle|string|true|none|Title of the page for display|
|blocks|[[Block](#schemablock)]|true|none|The revision's body, rendered|
|body|string|true|none|The revision's body (wikitext)|
|isLatest|boolean|true|none|Whether this is the page's current revision|
