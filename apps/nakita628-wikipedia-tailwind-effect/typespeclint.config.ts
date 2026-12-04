// Lint settings for main.tsp, loaded through `tspconfig.yaml` (`typespeclint/recommended`).
// The nearest `typespeclint.config.*`, walking up from the directory of `tspconfig.yaml`, is used,
// so this file is self-contained.
//
// The built-in typespeclint rules (an API-design checklist) are extended with this app's conventions
// as `customRules`. Built-in and custom rules are all `error` (compilation fails). No baseline
// (typespeclint.baseline.json) is used, so `breaking-change`, which compares against it, is turned off.
//
// This file is loaded with Node.js type stripping, so type-only imports must be `import type`.

import {
  getFormat,
  getMaxLength,
  getSourceLocation,
  isUnknownType,
  navigateProgram,
} from '@typespec/compiler'
import type {
  DecoratorApplication,
  Model,
  ModelProperty,
  Program,
  Scalar,
  Type,
} from '@typespec/compiler'
import { parse, SyntaxKind, visitChildren } from '@typespec/compiler/ast'
import type { Node } from '@typespec/compiler/ast'
import { defineConfig, defineRule } from 'typespeclint'

// ===========================================================================
// Shared helpers
// ===========================================================================

/** The app's own `.tsp` files (excluding the `.tsp` files of imported libraries). */
function projectScripts(program: Program) {
  return [...program.sourceFiles.values()].filter(
    (script) => program.getSourceFileLocationContext(script.file).type === 'project',
  )
}

/** Whether a node is written in the app's own `.tsp`. */
function isInProject(program: Program, node: Node | undefined) {
  if (node === undefined) {
    return false
  }
  const location = getSourceLocation(node)
  if (location.isSynthetic === true) {
    return false
  }
  return projectScripts(program).some((script) => script.file.path === location.file.path)
}

/** The AST node of an app `model Foo { ... }` statement. `undefined` for model expressions and template instances. */
function projectModelStatement(program: Program, model: Model) {
  const node = model.node
  return node !== undefined && node.kind === SyntaxKind.ModelStatement && isInProject(program, node)
    ? node
    : undefined
}

/**
 * Find a decorator by name (`statusCode`, `body` ...).
 * Compare names: comparing the identity of `@typespec/http` functions fails when there are separate physical copies.
 */
function findDecorator(type: Type, name: string) {
  if (!('decorators' in type)) {
    return undefined
  }
  return type.decorators.find(
    (application) =>
      application.definition?.name === `@${name}` || application.decorator.name === `$${name}`,
  )
}

function hasDecorator(type: Type, name: string) {
  return findDecorator(type, name) !== undefined
}

/** The first argument of a decorator, only when it is a string. */
function stringArgument(application: DecoratorApplication) {
  const value = application.args[0]?.jsValue
  return typeof value === 'string' ? value : undefined
}

/** The header name of an `@header` property (the property name when there is no argument). `undefined` if not `@header`. */
function headerName(property: ModelProperty) {
  const header = findDecorator(property, 'header')
  return header === undefined ? undefined : (stringArgument(header) ?? property.name)
}

/** The `@statusCode` / `@header` / `@body` properties of a model. Any one of them makes it a response envelope. */
function envelopeProperties(model: Model) {
  return [...model.properties.values()].filter(
    (property) =>
      hasDecorator(property, 'statusCode') ||
      hasDecorator(property, 'header') ||
      hasDecorator(property, 'body'),
  )
}

/** Whether the property is declared on the model itself, not copied by a spread or `is`. */
function isOwnProperty(property: ModelProperty) {
  return property.node !== undefined && property.node.parent === property.model?.node
}

/** Whether the node is the parameter list of `op foo(a: string, b: int32)` (a model expression in the AST). */
function isOperationParameterList(node: Node) {
  const parent = node.parent
  return (
    parent !== undefined &&
    parent.kind === SyntaxKind.OperationSignatureDeclaration &&
    parent.parameters === node
  )
}

/** The variant types of a union, or just the type itself. */
function unwrapUnion(type: Type) {
  return type.kind === 'Union' ? [...type.variants.values()].map((variant) => variant.type) : [type]
}

/** The verb at the start of a name (matched with an uppercase first letter). `read` for `ReadTodo`. */
function findVerbPrefix(name: string, verbs: readonly string[]) {
  return verbs.find((verb) => name.startsWith(`${verb.slice(0, 1).toUpperCase()}${verb.slice(1)}`))
}

/** Whether this is an array model. Both `Array<T>` and `T[]` become models keyed by `integer`. */
// A type guard (narrows type to Model at the call site), so the return type is written
function isArrayModel(type: Type): type is Model {
  return type.kind === 'Model' && type.indexer?.key.name === 'integer'
}

// Each rule's comment has this form (every example is a fragment inside `@service namespace Demo;`):
//   line 1: what is forbidden or required
//   then:   why (what goes wrong in the generated code / docs)
//   NG:     code that is reported
//   OK:     code that is not reported

// ===========================================================================
// Constructs that lose or break information in the OpenAPI output
// ===========================================================================

/**
 * Forbids `//` and `/* *\/` comments; write `/** *\/` instead.
 * Only `/** *\/` becomes the OpenAPI description; `//` reaches neither the zod schemas nor `api.md`.
 *
 * NG:
 * ```tsp
 * model User {
 *   // Display name
 *   name: string;
 * }
 * ```
 *
 * OK:
 * ```tsp
 * model User {
 *   /** Display name *\/
 *   name: string;
 * }
 * ```
 */
const noLineComment = defineRule()({
  name: 'no-line-comment',
  description: 'Requires `/** ... */` doc comments instead of `//` and `/* ... */` comments.',
  defaults: {},
  run({ program, report }) {
    for (const script of projectScripts(program)) {
      // The compiler parses without `comments: true`, so parse again here.
      const { comments } = parse(script.file.text, { comments: true })
      for (const comment of comments) {
        // `/** */` is a BlockComment to the parser too, so tell them apart by the leading characters.
        const isDocComment =
          comment.kind === SyntaxKind.BlockComment &&
          script.file.text.startsWith('/**', comment.pos)
        if (!isDocComment) {
          report(
            { file: script.file, pos: comment.pos, end: comment.end },
            'This comment is not reflected in the OpenAPI document. Write it as a `/** ... */` doc comment so it reaches the OpenAPI description, the generated schemas and api.md.',
          )
        }
      }
    }
  },
})

/**
 * Do not declare response headers in the spec (except `contentType`).
 * With response headers, generating the OpenAPI document (`getOpenAPI31Document()`) throws.
 * Set headers in the handler. Request headers (`@header` on op parameters) are out of scope.
 *
 * NG:
 * ```tsp
 * op login(): {
 *   @statusCode statusCode: 200;
 *   @header("Set-Cookie") setCookie: string;
 *   @body body: User;
 * };
 * ```
 *
 * OK:
 * ```tsp
 * op login(): {
 *   @statusCode statusCode: 200;
 *   @body body: User;
 * };
 * ```
 */
const noResponseHeader = defineRule<{ allow: string[] }>()({
  name: 'no-response-header',
  description:
    'Forbids response headers other than `contentType`, which break OpenAPI document generation.',
  category: 'responses',
  defaults: { allow: ['contentType'] },
  run({ program, options, report }) {
    navigateProgram(program, {
      model(model) {
        const isResponse = [...model.properties.values()].some((property) =>
          hasDecorator(property, 'statusCode'),
        )
        if (!isInProject(program, model.node) || !isResponse) {
          return
        }
        for (const property of model.properties.values()) {
          const name = headerName(property)
          if (
            name === undefined ||
            options.allow.includes(property.name) ||
            options.allow.includes(name)
          ) {
            continue
          }
          report(
            property,
            `Response header "${name}" is declared in the spec. Generating the OpenAPI document (\`getOpenAPI31Document()\`) then throws — set the header in the handler instead.`,
          )
        }
      },
    })
  },
})

/**
 * No `@example` on envelopes (models with `@statusCode` / `@header` / `@body`).
 * The example is built from every property of the model, so `statusCode` and friends get mixed in. Put it on the `@body` target.
 *
 * NG:
 * ```tsp
 * model User {
 *   name: string;
 * }
 * @example(#{ statusCode: 200, body: #{ name: "alice" } })
 * model UserResponse {
 *   @statusCode statusCode: 200;
 *   @body body: User;
 * }
 * ```
 *
 * OK:
 * ```tsp
 * @example(#{ name: "alice" })
 * model User {
 *   name: string;
 * }
 * model UserResponse {
 *   @statusCode statusCode: 200;
 *   @body body: User;
 * }
 * ```
 */
const noExampleOnEnvelope = defineRule()({
  name: 'no-example-on-envelope',
  description:
    'Forbids `@example` on response envelope models, where it leaks `@statusCode` / `@header` into the example.',
  category: 'responses',
  defaults: {},
  run({ analysis, report }) {
    for (const model of analysis.models) {
      const example = findDecorator(model, 'example')
      const envelope = envelopeProperties(model)
      if (example === undefined || envelope.length === 0) {
        continue
      }
      const properties = envelope.map((property) => `\`${property.name}\``).join(' / ')
      report(
        example.node ?? model,
        `Model "${model.name}" carries @example and declares ${properties}. The example would include them; move @example onto the body model instead.`,
      )
    }
  },
})

// ===========================================================================
// Naming
// ===========================================================================

/**
 * Forbids model names derived from the op name (`ReadPostResponse` ...).
 * Schemas of the same shape multiply per op, and the name no longer says what it holds.
 * Request bodies (`CreatePostRequest` ...) have no other name, so they are out of scope (`allowSuffixes`).
 *
 * NG:
 * ```tsp
 * model ReadPostResponse {
 *   id: string;
 *   text: string;
 * }
 * op read(): ReadPostResponse;
 * ```
 *
 * OK:
 * ```tsp
 * model Post {
 *   id: string;
 *   text: string;
 * }
 * op read(): Post;
 * model CreatePostRequest {
 *   text: string;
 * }
 * ```
 */
const noOperationDerivedModelName = defineRule<{ verbs: string[]; allowSuffixes: string[] }>()({
  name: 'no-operation-derived-model-name',
  description: 'Forbids model names derived from the operation that returns them.',
  category: 'models',
  defaults: {
    verbs: ['read', 'create', 'update', 'delete'],
    allowSuffixes: ['Request', 'Input', 'Body'],
  },
  run({ program, analysis, options, report }) {
    for (const model of analysis.models) {
      if (
        projectModelStatement(program, model) === undefined ||
        options.allowSuffixes.some((suffix) => model.name.endsWith(suffix))
      ) {
        continue
      }
      const verb = findVerbPrefix(model.name, options.verbs)
      // Only names whose rest after the verb starts uppercase are `<verb><resource>`. `Update` alone or `Reader` are nouns.
      const rest = verb === undefined ? '' : model.name.slice(verb.length)
      if (!/^[A-Z][a-zA-Z0-9]*$/u.test(rest)) {
        continue
      }
      const suggestion = rest.replace(/(Response|Result|Output)$/u, '')
      report(
        model,
        `Model "${model.name}" is named after an operation. Return the payload model directly and name it for what it holds — \`${suggestion}\` — instead.`,
      )
    }
  },
})

/**
 * The `***Response` suffix is reserved for envelopes (models with `@statusCode` / `@body`).
 * Name payload models for their payload. Response as a domain word (`SurveyResponse` ...) is allowed with `allow`.
 * Names that start with a verb are left to `no-operation-derived-model-name`.
 *
 * NG:
 * ```tsp
 * model PostResponse {
 *   id: string;
 *   text: string;
 * }
 * ```
 *
 * OK:
 * ```tsp
 * model Post {
 *   id: string;
 *   text: string;
 * }
 * model PostCreatedResponse {
 *   @statusCode statusCode: 201;
 *   @body body: Post;
 * }
 * ```
 */
const responseSuffixEnvelopeOnly = defineRule<{ allow: string[]; verbs: string[] }>()({
  name: 'response-suffix-envelope-only',
  description: 'Reserves the `***Response` suffix for models carrying @statusCode / @body.',
  category: 'models',
  defaults: {
    allow: ['FormResponse', 'SurveyResponse', 'PollResponse', 'QuizResponse', 'HarResponse'],
    verbs: ['read', 'create', 'update', 'delete'],
  },
  run({ program, analysis, options, report }) {
    for (const model of analysis.models) {
      if (
        projectModelStatement(program, model) === undefined ||
        !model.name.endsWith('Response') ||
        options.allow.includes(model.name) ||
        envelopeProperties(model).length > 0 ||
        findVerbPrefix(model.name, options.verbs) !== undefined
      ) {
        continue
      }
      report(
        model,
        `Model "${model.name}" is not a response envelope (it has no @statusCode / @body), so the \`Response\` suffix says nothing about it. Name it for the payload it holds.`,
      )
    }
  },
})

/** `Albums` -> `Album`, `ItemSummaries` -> `ItemSummary`. Anything else is returned as is. */
function singularize(name: string) {
  if (name.endsWith('ies')) {
    return `${name.slice(0, -3)}y`
  }
  return name.endsWith('s') && !name.endsWith('ss') ? name.slice(0, -1) : name
}

/**
 * Arrays are models named `***List`.
 * With an unnamed `Post[]`, no `***ListSchema` is generated for the usecase to validate with.
 *
 * NG:
 * ```tsp
 * model Posts is Array<Post>;
 * op list(): Post[];
 * ```
 *
 * OK:
 * ```tsp
 * model PostList is Array<Post>;
 * op list(): PostList;
 * ```
 */
const listModelNaming = defineRule()({
  name: 'list-model-naming',
  description: 'Requires array models to be declared and named `***List`.',
  category: 'models',
  defaults: {},
  run({ program, analysis, report }) {
    /** Report an unnamed array (`Todo[]`) used as a payload. */
    function checkBareArray(name: string, type: Type, target: Type) {
      // `model TodoList is Array<Todo>;` has its own name. The name of `Todo[]` is `Array`.
      if (!isArrayModel(type) || type.name !== 'Array') {
        return
      }
      const item = type.indexer?.value
      const itemName = item !== undefined && 'name' in item ? String(item.name) : 'Item'
      report(
        target,
        `${name} is a bare array. Declare \`model ${itemName}List is Array<${itemName}>;\` and use that, so there is a named schema to validate against.`,
      )
    }

    for (const model of analysis.models) {
      if (
        projectModelStatement(program, model) !== undefined &&
        isArrayModel(model) &&
        !model.name.endsWith('List')
      ) {
        report(
          model,
          `Array model "${model.name}" should be named "${singularize(model.name)}List". A list is \`***List\`, so the generated schema reads as one.`,
        )
      }
    }
    navigateProgram(program, {
      modelProperty(property) {
        if (
          isInProject(program, property.node) &&
          isOwnProperty(property) &&
          hasDecorator(property, 'body')
        ) {
          checkBareArray(`Property "${property.name}"`, property.type, property)
        }
      },
    })
    for (const operation of analysis.operations) {
      for (const type of unwrapUnion(operation.returnType)) {
        checkBareArray(`Operation "${operation.name}"`, type, operation)
      }
    }
  },
})

/**
 * Every op has `@operationId`.
 * The names of the generated route, hook, RPC and usecase come from it. Without it, the name is derived from the route and drifts from the implementation.
 *
 * NG:
 * ```tsp
 * @get
 * @route("/posts/{postId}")
 * op read(@path postId: string): Post;
 * ```
 *
 * OK:
 * ```tsp
 * @get
 * @route("/posts/{postId}")
 * @operationId("readPost")
 * op read(@path postId: string): Post;
 * ```
 */
const requireOperationId = defineRule()({
  name: 'require-operation-id',
  description: 'Requires @operationId on every operation.',
  category: 'operations',
  defaults: {},
  run({ analysis, report }) {
    for (const operation of analysis.operations) {
      if (!hasDecorator(operation, 'operationId')) {
        report(
          operation,
          `Operation "${operation.name}" has no @operationId. Add one — it names the generated route, the hook, the usecase and the service.`,
        )
      }
    }
  },
})

/**
 * `@operationId` starts with a fixed verb (`read` / `list` / `create` / `update` / `delete`).
 * Usecase and service names are taken from it, so do not add other words such as `get` / `fetch`.
 *
 * NG:
 * ```tsp
 * @operationId("getPost")
 * op read(@path postId: string): Post;
 * ```
 *
 * OK:
 * ```tsp
 * @operationId("readPost")
 * op read(@path postId: string): Post;
 * ```
 */
const operationIdNaming = defineRule<{ verbs: string[] }>()({
  name: 'operation-id-naming',
  description:
    'Requires @operationId to start with `read` / `list` / `create` / `update` / `delete`.',
  category: 'operations',
  defaults: { verbs: ['read', 'list', 'create', 'update', 'delete'] },
  run({ analysis, options, report }) {
    for (const operation of analysis.operations) {
      const decorator = findDecorator(operation, 'operationId')
      const operationId = decorator === undefined ? undefined : stringArgument(decorator)
      if (operationId === undefined || options.verbs.some((verb) => operationId.startsWith(verb))) {
        continue
      }
      const verbs = options.verbs.map((verb) => `\`${verb}\``).join(' / ')
      report(
        decorator?.node ?? operation,
        `@operationId "${operationId}" does not start with ${verbs}. The usecase and the service take their name from it, so keep to those verbs.`,
      )
    }
  },
})

// ===========================================================================
// Documentation
// ===========================================================================

/**
 * Write descriptions as `/** ... *\/`, not `@doc("...")`.
 * The output is the same, so stick to the comment style used in this codebase.
 *
 * NG:
 * ```tsp
 * @doc("Post")
 * model Post {
 *   text: string;
 * }
 * ```
 *
 * OK:
 * ```tsp
 * /** Post *\/
 * model Post {
 *   text: string;
 * }
 * ```
 */
const noDocDecorator = defineRule()({
  name: 'no-doc-decorator',
  description: 'Requires `/** ... */` doc comments instead of the @doc decorator.',
  defaults: {},
  run({ program, report }) {
    // `model B is A` copies the decorators of A, so do not report the same `@doc` twice.
    const reported = new Set<Node>()

    function check(name: string, type: Type) {
      const node = findDecorator(type, 'doc')?.node
      if (
        isInProject(program, type.node) &&
        node !== undefined &&
        node.kind === SyntaxKind.DecoratorExpression &&
        !reported.has(node)
      ) {
        reported.add(node)
        report(
          node,
          `"${name}" is documented with @doc. Write it as a \`/** ... */\` doc comment instead.`,
        )
      }
    }

    navigateProgram(program, {
      model: (type) => {
        check(type.name, type)
      },
      modelProperty(type) {
        if (isOwnProperty(type)) {
          check(type.name, type)
        }
      },
      enum: (type) => {
        check(type.name, type)
      },
      union: (type) => {
        check(type.name ?? '(anonymous union)', type)
      },
      interface: (type) => {
        check(type.name, type)
      },
      operation: (type) => {
        check(type.name, type)
      },
      scalar: (type) => {
        check(type.name, type)
      },
    })
  },
})

// ===========================================================================
// TypeSpec in general
// ===========================================================================

/** The display name for `unknown` / `unknown[]` / `Record<unknown>`, otherwise `undefined`. */
function describeUnknown(type: Type) {
  if (isUnknownType(type)) {
    return 'unknown'
  }
  if (type.kind !== 'Model' || type.indexer === undefined || !isUnknownType(type.indexer.value)) {
    return undefined
  }
  return type.indexer.key.name === 'integer' ? 'unknown[]' : 'Record<unknown>'
}

/**
 * Forbids `unknown`.
 * The generated zod schema validates nothing, and the client sees `any`.
 *
 * NG:
 * ```tsp
 * model Post {
 *   meta: unknown;
 *   attrs: Record<unknown>;
 * }
 * ```
 *
 * OK:
 * ```tsp
 * model Post {
 *   meta: PostMeta;
 *   attrs: Record<string>;
 * }
 * ```
 */
const noUnknownType = defineRule()({
  name: 'no-unknown-type',
  description: 'Forbids `unknown`, which erases validation in the generated schema.',
  category: 'properties',
  defaults: {},
  run({ program, report }) {
    function check(name: string, type: Type, target: Type) {
      const typeName = describeUnknown(type)
      if (isInProject(program, target.node) && typeName !== undefined) {
        report(
          target,
          `"${name}" is typed as \`${typeName}\`. Give it a concrete type so the generated schema keeps validating.`,
        )
      }
    }

    navigateProgram(program, {
      modelProperty(property) {
        if (isOwnProperty(property)) {
          check(property.name, property.type, property)
        }
      },
      operation(operation) {
        check(`${operation.name}()`, operation.returnType, operation)
      },
    })
  },
})

/**
 * Forbids models with neither properties nor a base model.
 * The schema accepts anything and tells the reader nothing.
 *
 * NG:
 * ```tsp
 * model Post {}
 * ```
 *
 * OK:
 * ```tsp
 * model Post {
 *   id: string;
 * }
 * model PinnedPost extends Post {}
 * ```
 */
const noEmptyModel = defineRule()({
  name: 'no-empty-model',
  description: 'Forbids models with no properties and no `extends` / `is`.',
  category: 'models',
  defaults: {},
  run({ program, analysis, report }) {
    for (const model of analysis.models) {
      const node = projectModelStatement(program, model)
      if (
        node !== undefined &&
        node.is === undefined &&
        node.extends === undefined &&
        node.properties.length === 0
      ) {
        report(
          model,
          `Model "${model.name}" is empty. Give it properties, or say what it is with \`extends\` / \`is\`.`,
        )
      }
    }
  },
})

/**
 * A model whose whole body is a single spread is written with `is`.
 * A spread only copies the properties; the relationship to the original model and its decorators are lost.
 *
 * NG:
 * ```tsp
 * model AuthUser {
 *   ...User;
 * }
 * ```
 *
 * OK:
 * ```tsp
 * model AuthUser is User;
 * ```
 */
const preferIsOverSpread = defineRule()({
  name: 'prefer-is-over-spread',
  description: 'Requires `is` on models whose whole body is a single spread.',
  category: 'models',
  defaults: {},
  run({ program, analysis, report }) {
    for (const model of analysis.models) {
      const node = projectModelStatement(program, model)
      if (node === undefined || node.is !== undefined || node.extends !== undefined) {
        continue
      }
      const [only] = node.properties
      if (node.properties.length !== 1 || only?.kind !== SyntaxKind.ModelSpreadProperty) {
        continue
      }
      const location = getSourceLocation(only.target)
      const target = location.file.text.slice(location.pos, location.end)
      report(
        model,
        `Model "${model.name}" only spreads another model. Write \`model ${model.name} is ${target};\` to keep the relationship and the decorators.`,
      )
    }
  },
})

/**
 * Limits the nesting of inline models (`{ ... }`) to `maxDepth` levels.
 * Nesting stacks unnamed schemas that the generated code cannot refer to by name.
 * The envelope `{ @statusCode ...; @body ... }` written as an op's return type counts as one level. Op parameter lists do not count.
 *
 * NG:
 * ```tsp
 * model Post {
 *   author: {
 *     profile: {
 *       name: string;
 *     };
 *   };
 * }
 * ```
 *
 * OK:
 * ```tsp
 * model Profile {
 *   name: string;
 * }
 * model Author {
 *   profile: Profile;
 * }
 * model Post {
 *   author: Author;
 * }
 * ```
 */
const noDeepInlineModel = defineRule<{ maxDepth: number }>()({
  name: 'no-deep-inline-model',
  description: 'Limits how deeply inline (anonymous) models may nest.',
  category: 'models',
  defaults: { maxDepth: 1 },
  run({ program, options, report }) {
    // Inline models are unnamed types, so walk the AST to know where they are written.
    function visit(node: Node, depth: number) {
      let nextDepth = depth
      if (node.kind === SyntaxKind.ModelExpression && !isOperationParameterList(node)) {
        nextDepth = depth + 1
        // Report only the first level that exceeds the limit.
        if (nextDepth === options.maxDepth + 1) {
          report(
            node,
            `Inline model is nested ${nextDepth} levels deep (max ${options.maxDepth}). Extract it into a named model.`,
          )
        }
      }
      visitChildren(node, (child) => {
        visit(child, nextDepth)
      })
    }

    for (const script of projectScripts(program)) {
      visitChildren(script, (child) => {
        visit(child, 0)
      })
    }
  },
})

// ===========================================================================
// Input and errors
// ===========================================================================

/** `T` for `HttpPart<T>`, otherwise the type itself. Extracts the type of each multipart part. */
function unwrapHttpPart(type: Type) {
  if (type.kind !== 'Model' || type.name !== 'HttpPart') {
    return type
  }
  const [arg] = type.templateMapper?.args ?? []
  return arg !== undefined && arg.entityKind === 'Type' ? arg : type
}

/** Whether a scalar is based on `string` (including `scalar username extends string`). */
// Recursive, so the return type is written (it cannot be inferred otherwise)
function isStringScalar(type: Scalar): boolean {
  return (
    type.name === 'string' || (type.baseScalar !== undefined && isStringScalar(type.baseScalar))
  )
}

/** Whether the string has a bounded length: `@maxLength`, or a fixed-length `@format` (cuid2 ...), searched up to the base scalar. */
// Recursive, so the return type is written (it cannot be inferred otherwise)
function isBoundedScalar(program: Program, type: Scalar | undefined, formats: string[]): boolean {
  if (type === undefined) {
    return false
  }
  const format = getFormat(program, type)
  return (
    getMaxLength(program, type) !== undefined ||
    (format !== undefined && formats.includes(format)) ||
    isBoundedScalar(program, type.baseScalar, formats)
  )
}

/** The properties an op takes as input: the parameters themselves and the properties of the body model (JSON / multipart). */
function inputProperties(operation: { parameters: Model }) {
  return [...operation.parameters.properties.values()].flatMap((parameter) => {
    const type = parameter.type
    return type.kind === 'Model' && type.name !== 'HttpPart' && type.indexer === undefined
      ? [...type.properties.values()]
      : [parameter]
  })
}

/**
 * Every string an op takes as input (path / query / header parameters and request body properties) has an upper bound.
 * An unbounded string is a way to make huge requests exhaust the CPU and memory of the Worker.
 * `@maxLength` becomes `.max()` in the generated zod schema and stops input at the boundary, before it reaches the DB.
 * `@maxLength` on the scalar counts too. A fixed-length `@format` (`formats`, cuid2 by default) needs none.
 *
 * NG:
 * ```tsp
 * op get(@query url: string): LinkPreview;
 * ```
 *
 * OK:
 * ```tsp
 * op get(@maxLength(2048) @query url: string): LinkPreview;
 * ```
 */
const inputStringMaxLength = defineRule<{ formats: string[] }>()({
  name: 'input-string-max-length',
  description: 'Requires @maxLength on every string an operation accepts.',
  category: 'parameters',
  defaults: { formats: ['cuid2'] },
  run({ program, analysis, options, report }) {
    const reported = new Set<ModelProperty>()
    for (const operation of analysis.operations) {
      for (const property of inputProperties(operation)) {
        const type = unwrapHttpPart(property.type)
        const strings = unwrapUnion(type).filter(
          (variant): variant is Scalar => variant.kind === 'Scalar' && isStringScalar(variant),
        )
        if (
          strings.length === 0 ||
          reported.has(property) ||
          getMaxLength(program, property) !== undefined ||
          options.formats.includes(getFormat(program, property) ?? '') ||
          strings.every((scalar) => isBoundedScalar(program, scalar, options.formats))
        ) {
          continue
        }
        reported.add(property)
        report(
          property,
          `Input "${property.name}" of ${operation.name}() is a string with no upper bound. Add @maxLength or a fixed-length @format (${options.formats.join(' / ')}), here or on its scalar, so the generated schema rejects oversized input at the boundary.`,
        )
      }
    }
  },
})

/** The status codes of the responses (the 404 of `@statusCode statusCode: 404`). */
function statusCodes(operation: { returnType: Type }) {
  return unwrapUnion(operation.returnType).flatMap((type) => {
    if (type.kind !== 'Model') {
      return []
    }
    return [...type.properties.values()].flatMap((property) =>
      hasDecorator(property, 'statusCode') && property.type.kind === 'Number'
        ? [property.type.value]
        : [],
    )
  })
}

/**
 * Every op declares 500, and ops that take input declare 422.
 * `app.onError` returns 500 for any op, and the defaultHook of OpenAPIHono returns 422 when input validation fails.
 * Unless the spec lists them, the types of the generated hooks miss those failures and the UI fails to handle them.
 *
 * NG:
 * ```tsp
 * op get(@path postId: postId): Post | NotFoundProblemResponse;
 * ```
 *
 * OK:
 * ```tsp
 * op get(@path postId: postId):
 *   | Post
 *   | NotFoundProblemResponse
 *   | ValidationProblemResponse
 *   | InternalServerProblemResponse;
 * ```
 */
const standardErrorResponses = defineRule()({
  name: 'standard-error-responses',
  description: 'Requires 500 on every operation and 422 on operations that accept input.',
  category: 'responses',
  defaults: {},
  run({ analysis, report }) {
    for (const operation of analysis.operations) {
      const codes = statusCodes(operation)
      const required = operation.parameters.properties.size > 0 ? [422, 500] : [500]
      const missing = required.filter((code) => !codes.includes(code))
      if (missing.length > 0) {
        report(
          operation,
          `Operation "${operation.name}" does not declare ${missing.join(' / ')}. app.onError always returns 500 and validation failures return 422, so list them (ValidationProblemResponse / InternalServerProblemResponse) for the generated hooks to type them.`,
        )
      }
    }
  },
})

/**
 * The status code of one response. Without `@statusCode`, like the HTTP library,
 * a model counts as 200 and `void` as 204. `@statusCode` on a base model (`extends`) is seen too.
 */
function responseStatusCode(type: Type): number | undefined {
  if (type.kind === 'Intrinsic' && type.name === 'void') {
    return 204
  }
  if (type.kind !== 'Model') {
    return undefined
  }
  for (let model: Model | undefined = type; model !== undefined; model = model.baseModel) {
    for (const property of model.properties.values()) {
      if (hasDecorator(property, 'statusCode') && property.type.kind === 'Number') {
        return property.type.value
      }
    }
  }
  return 200
}

/**
 * The responses of an op are listed in ascending status code order (2xx -> 3xx -> 4xx -> 5xx).
 * The spec then reads from success to failure, and the generated routes / api.md follow the same order.
 *
 * NG:
 * ```tsp
 * op create(@body body: CreatePostRequest):
 *   | Post
 *   | TooManyRequestsProblemResponse
 *   | ValidationProblemResponse
 *   | InternalServerProblemResponse;
 * ```
 *
 * OK:
 * ```tsp
 * op create(@body body: CreatePostRequest):
 *   | Post
 *   | ValidationProblemResponse
 *   | TooManyRequestsProblemResponse
 *   | InternalServerProblemResponse;
 * ```
 */
const responseStatusOrder = defineRule()({
  name: 'response-status-order',
  description:
    'Requires the responses of an operation to be listed in ascending status code order.',
  category: 'responses',
  defaults: {},
  run({ analysis, report }) {
    for (const operation of analysis.operations) {
      const codes = unwrapUnion(operation.returnType).flatMap((type) => {
        const code = responseStatusCode(type)
        return code === undefined ? [] : [code]
      })
      const sorted = codes.toSorted((a, b) => a - b)
      if (codes.some((code, index) => code !== sorted[index])) {
        report(
          operation,
          `Responses of ${operation.name}() are listed as ${codes.join(', ')}. List them in ascending status code order (${sorted.join(', ')}): 2xx, then 3xx, 4xx and 5xx.`,
        )
      }
    }
  },
})

/**
 * Shared error responses (models with `@error`) are declared in ascending status code order.
 * It matches the response order of ops (`response-status-order`) and makes them easy to find in the spec.
 * The order among equal codes (two 403s ...) does not matter.
 *
 * NG:
 * ```tsp
 * @error model ValidationProblemResponse { @statusCode statusCode: 422; ... }
 * @error model BadRequestProblemResponse { @statusCode statusCode: 400; ... }
 * ```
 *
 * OK:
 * ```tsp
 * @error model BadRequestProblemResponse { @statusCode statusCode: 400; ... }
 * @error model ValidationProblemResponse { @statusCode statusCode: 422; ... }
 * ```
 */
const errorResponseOrder = defineRule()({
  name: 'error-response-order',
  description: 'Requires @error response models to be declared in ascending status code order.',
  category: 'responses',
  defaults: {},
  run({ program, analysis, report }) {
    const declared = analysis.models
      .flatMap((model) => {
        const node = projectModelStatement(program, model)
        const code = responseStatusCode(model)
        return node !== undefined && hasDecorator(model, 'error') && code !== undefined
          ? [{ model, code, position: node.pos }]
          : []
      })
      .toSorted((a, b) => a.position - b.position)
    for (const [index, current] of declared.entries()) {
      const previous = declared[index - 1]
      if (previous !== undefined && previous.code > current.code) {
        report(
          current.model,
          `Error response "${current.model.name}" (${current.code}) is declared after "${previous.model.name}" (${previous.code}). Declare @error response models in ascending status code order: ${declared
            .map((entry) => entry.code)
            .toSorted((a, b) => a - b)
            .join(', ')}.`,
        )
      }
    }
  },
})

export default defineConfig({
  extends: ['recommended'],
  // The built-in rules (every section of the checklist) are all error: once main.tsp follows them,
  // a regression stops the compilation. For an intended violation, write `#suppress` with a reason at the declaration.
  categories: {
    evolution: 'error',
    security: 'error',
    flows: 'error',
    models: 'error',
    properties: 'error',
    operations: 'error',
    parameters: 'error',
    responses: 'error',
  },
  customRules: [
    noLineComment,
    noResponseHeader,
    noExampleOnEnvelope,
    noOperationDerivedModelName,
    responseSuffixEnvelopeOnly,
    listModelNaming,
    requireOperationId,
    operationIdNaming,
    noDocDecorator,
    noUnknownType,
    noEmptyModel,
    preferIsOverSpread,
    noDeepInlineModel,
    inputStringMaxLength,
    standardErrorResponses,
    responseStatusOrder,
    errorResponseOrder,
  ],
  rules: {
    // There is no published version, so there is no compatibility check against a baseline.
    'breaking-change': 'off',

    // Stop op parameters / responses without a description. Only these reach the OpenAPI description and api.md.
    // NG: op get(@path postId: postId): ...
    // OK: op get(/** ID of the post to read *\/ @path postId: postId): ...
    'parameter-documented': 'error',
    // NG: op remove(...): { @statusCode statusCode: 204; } | ...   // no description for the 204
    // OK: @returnsDoc("Deleted the post (no body)") op remove(...): { @statusCode statusCode: 204; } | ...
    'response-documented': 'error',

    // Payload models carry @example (the examples in api.md and Swagger UI).
    // Multipart models cannot hold example values in HttpPart<T>: if one is added, list it in `ignore`
    // (e.g. `['error', { ignore: ['CreatePostRequest'] }]`).
    // NG: model CreateSessionRequest { username: username; password: password; }
    // OK: @example(#{ username: "alice", password: "secret123" }) model CreateSessionRequest { ... }
    'example-required': 'error',
    // Do not leave standardized data (ISO 4217 currencies, ISO 3166-1 countries, E.164 phone numbers ...) as free strings.
    // NG: currency: string;
    // OK: @pattern("^[A-Z]{3}$") currency: string;  // ISO 4217
    'standard-format': 'error',

    // Errors are RFC 9457 problem details. `type` is `/problems/<slug>`.
    // NG: a 404 body of `{ message: string }` / `type: "not_found"`
    // OK: `NotFoundProblemResponse` (`contentType: "application/problem+json"`, with the body `NotFoundProblem` holding
    //     `type: "/problems/not-found"` / `title` / `status` / `detail` / `instance`)
    'response-problem-details': ['error', { typePattern: '^/problems/[a-z0-9]+(-[a-z0-9]+)*$' }],
    // Every op returns at least one success response and one failure response.
    // NG: op read(@path postId: postId): Post;
    // OK: op read(@path postId: postId): Post | NotFoundProblemResponse;
    'operation-responses': 'error',

    'no-line-comment': 'error',
    'no-response-header': 'error',
    'no-example-on-envelope': 'error',
    'no-operation-derived-model-name': 'error',
    'response-suffix-envelope-only': 'error',
    'list-model-naming': 'error',
    'require-operation-id': 'error',
    'operation-id-naming': 'error',
    'no-doc-decorator': 'error',
    'no-unknown-type': 'error',
    'no-empty-model': 'error',
    'prefer-is-over-spread': 'error',
    'no-deep-inline-model': 'error',
    'input-string-max-length': 'error',
    'standard-error-responses': 'error',
    'response-status-order': 'error',
    'error-response-order': 'error',
  },
})
