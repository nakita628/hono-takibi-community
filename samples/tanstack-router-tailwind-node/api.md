<h1 id="tanstack-router-tailwind-node-api">tanstack-router-tailwind-node API v1.0.0</h1>

> Scroll down for code samples, example requests and responses. Select a language for code samples from the tabs above or the mobile navigation menu.

<h1 id="tanstack-router-tailwind-node-api-hello">hello</h1>

## readHello

<a id="opIdreadHello"></a>

> Code samples

```bash
curl http://localhost:5173/api/hello \
  -H 'Accept: application/json'
```

`GET /hello`

Returns a greeting message.

> Example responses

> 200 Response

```json
{
  "message": "Hono🔥"
}
```

> 500 Response

```json
{
  "type": "/problems/internal-server-error",
  "title": "Internal Server Error",
  "status": 500,
  "detail": "An unexpected error occurred.",
  "instance": "/api/hello"
}
```

<h3 id="readhello-responses">Responses</h3>

|Status|Meaning|Description|Schema|
|---|---|---|---|
|200|OK|The request has succeeded.|[Message](#schemamessage)|
|500|Internal Server Error|500 Internal Server Error (`application/problem+json`), returned by app.onError.|[InternalServerProblem](#schemainternalserverproblem)|

<aside class="success">
This operation does not require authentication
</aside>

# Schemas

<h2 id="tocS_Message">Message</h2>
<!-- backwards compatibility -->
<a id="schemamessage"></a>
<a id="schema_Message"></a>
<a id="tocSmessage"></a>
<a id="tocsmessage"></a>

```json
{
  "message": "Hono🔥"
}
```

A greeting message.

### Properties

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|message|string|true|none|The message text|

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
  "instance": "/api/hello"
}
```

RFC 9457 problem details for an unexpected server failure.

### Properties

|Name|Type|Required|Restrictions|Description|
|---|---|---|---|---|
|type|string|true|none|Problem type identifier (relative URI reference)|
|title|string|true|none|Short human-readable summary of the problem type|
|status|number|true|none|HTTP status code, repeated in the body as RFC 9457 allows|
|detail|string|true|none|Human-readable explanation of this occurrence|
|instance|string|true|none|URI reference of this occurrence (the request path)|

#### Enumerated Values

|Property|Value|
|---|---|
|type|/problems/internal-server-error|
|title|Internal Server Error|
|status|500|
