import "@typespec/http";
import "@typespec/openapi";

using Http;
using OpenAPI;

@service(#{ title: "tanstack-router-tailwind-node API" })
@info(#{ version: "1.0.0" })
namespace Api;

/** A greeting message. */
@example(#{ message: "Hono🔥" })
model Message {
  /** The message text */
  message: string;
}

/** RFC 9457 problem details for an unexpected server failure. */
@example(#{
  type: "/problems/internal-server-error",
  title: "Internal Server Error",
  status: 500,
  detail: "An unexpected error occurred.",
  instance: "/api/hello",
})
model InternalServerProblem {
  /** Problem type identifier (relative URI reference) */
  type: "/problems/internal-server-error";

  /** Short human-readable summary of the problem type */
  title: "Internal Server Error";

  /** HTTP status code, repeated in the body as RFC 9457 allows */
  status: 500;

  /** Human-readable explanation of this occurrence */
  detail: string;

  /** URI reference of this occurrence (the request path) */
  instance: string;
}

/** 500 Internal Server Error (`application/problem+json`), returned by app.onError. */
@error
model InternalServerProblemResponse {
  @statusCode statusCode: 500;
  @header contentType: "application/problem+json";
  @body body: InternalServerProblem;
}

@route("/hello")
@tag("hello")
namespace Hello {
  /** Returns a greeting message. */
  @get
  @operationId("readHello")
  op read(): Message | InternalServerProblemResponse;
}
