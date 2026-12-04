// Custom lint rules for this app (an oxlint JS plugin; rules are written like ESLint rules).
// The rules here look at the *contents* of the code, which the globs in the config cannot express.
//
// 1. Make the contract (Zod schemas) readable by people and AI
//   schema-pascal-case        schema variables are PascalCase
//   schema-meta               schemas carry a description (.meta / .describe)
//   schema-readonly           container schemas (z.object / z.array ...) chain .readonly() at every nesting level
//   schema-property-meta      z.object properties carry a description too
//   schema-example            string / number / boolean / enum schemas carry an example
//   schema-example-type       the example matches the schema's type
//   schema-example-shape      an object example has the same properties as its schema
//   schema-blank-line         schema declarations are separated by a blank line
//   valibot-meta              valibot form schemas pipe v.description(...) and v.examples(...)
// 2. Consistent names and placement
//   logic-camel-case          non-schema names are camelCase (UPPER_SNAKE for constants; app/api/** only)
//   layer-suffix-pascal-case  *UseCase / *Service / *Domain start uppercase (import aliases included)
//   layer-namespace-alias     a layer barrel alias is <Module><Layer> (PostService ...) and the functions used exist in that module
// 3. Layers and boundaries (handler -> usecase -> service, the HTTP edge)
//   no-usecase-to-usecase     a usecase does not import another usecase
//   no-service-to-service     a service does not import another service
//   domain-only-from-usecases only usecases and domain may import domain (not handlers, services, middleware or the frontend)
//   handler-one-usecase       a handler calls at most one usecase
//   no-empty-string-fallback  a missing value is not turned into an empty string
//   effect-generator-style    Effect is written with yield* inside Effect.gen, not with combinators
//   effect-run-at-edge        Effect.runPromise / runSync only in handlers, middleware and api/index.ts
//   handler-response-parse    success c.json(...) goes through XxxSchema.parse(...); problems are `{ … } as const`, never parsed (handlers, middleware, api/index.ts)
//   handler-request-valid     handler input is read only as const data = c.req.valid('...') (never the unvalidated request)
//   service-db-in-try         services touch db only inside the try of Effect.tryPromise
//   front-no-fetch            the frontend does not call fetch directly (generated SWR hooks / the shared client)
//   backend-fetch-in-services in the backend, only services may call fetch
//   service-fetch-options     service fetch calls pass redirect: 'manual' and signal
//   front-no-interactive-nesting  no buttons inside links
//   front-hover-only-visibility   no elements shown only on hover (touch screens have no hover)
// 4. Keep domain pure (the same input always gives the same result, with no side effects)
//   domain-import-allowlist   domain may import only zod, constants and other domain files
//   domain-no-nondeterminism  domain does not read the clock or create random values / UUIDs (the answer would change per call)
//   domain-no-side-effects    domain does no I/O (fetch / console / timers ...) and is not async (module-level let / var are stopped by no-let / no-var)
//   domain-require-test       every domain file has a sibling .test.ts
// 5. Do not modify values (validated or returned values are never changed afterwards)
//   no-let                    no let (no reassignment; build values with const and new values)
//   no-array-mutation         no array methods that mutate in place (push / sort / splice ...)
//   no-property-assignment    no assigning to object properties (obj.x = … / delete obj.x)
//   require-as-const          constant tables, and object / array literals the backend returns, end with as const
// 6. Do not hide failures (failures are named errors; swallowing one always logs it)
//   no-throw                  no throw in the backend (failures show up in the type through Effect.fail)
//   no-try-catch              no try / catch in the backend (name failures with Effect.tryPromise)
//   match-exhaustive          Match.value(...).pipe(...) ends with Match.exhaustive; no Match.orElse
//   match-status-order        a handler's Match.tag branches are ordered by the status code they return (the order of the responses in main.tsp)
//   catch-must-log            recovering with Effect.catch etc. must log or turn the failure into another failure
// 7. One shape (function arguments, classes, types)
//   layer-function-shape      exported usecase / service / domain functions take one argument: (input: z.infer<typeof <FunctionName>Input>)
//   no-class                  no classes in the backend (only Data.TaggedError in errors/)
//   no-return-type            no return type annotations (left to inference; type predicates and recursive functions excepted)
// 8. Write explanations and diagrams (TSDoc and mermaid diagrams)
//   require-tsdoc             exported backend functions carry TSDoc (plus @param input. / @returns / @example depending on the layer)
//   require-sequence-diagram  handlers and usecases carry a mermaid sequence diagram in their TSDoc
//   sequence-diagram-calls    the calls written in a usecase's sequence diagram exist in its body
//   require-er-diagram        services carry a mermaid diagram in their TSDoc (an erDiagram when they touch db)
// 9. Consistent test shape
//   e2e-test-in-describe      Playwright tests and hooks live inside test.describe (unit tests: vitest/require-top-level-describe)

import { existsSync, readFileSync } from 'node:fs'
import { dirname, relative, resolve } from 'node:path'

const PASCAL_CASE = /^[A-Z][A-Za-z0-9]*$/
const CAMEL_CASE = /^[a-z][A-Za-z0-9]*$/
const UPPER_SNAKE = /^[A-Z][A-Z0-9_]*$/
const LAYER_SUFFIX = /(UseCase|Service|Domain)$/

// ---------------------------------------------------------------------------
// Path-only checks (no-usecase-to-usecase and friends)
// ---------------------------------------------------------------------------

const USECASE_MODULE = /(^|[\\/])usecases[\\/][^\\/]+\.tsx?$/
const USECASE_BARREL = /(^|[\\/])usecases[\\/]index\.tsx?$/
const TEST_FILE = /\.test\.tsx?$/
// Where Effects may be run (the HTTP edge): handlers/, middleware/, app/api/index.ts
const EFFECT_EDGE = /(^|[\\/])api[\\/](handlers[\\/]|middleware[\\/]|index\.tsx?$)/
// Where the failure types (Data.TaggedError) live
const ERRORS_MODULE = /(^|[\\/])api[\\/]errors[\\/]/
// Whether an import specifier is a usecase (a same-folder `./x`, or a path containing `usecases`).
const USECASE_SPECIFIER = /(^|\/)usecases(\/|$)/

const SERVICE_MODULE = /(^|[\\/])services[\\/][^\\/]+\.tsx?$/
const SERVICE_BARREL = /(^|[\\/])services[\\/]index\.tsx?$/
// Whether an import specifier is a service (a same-folder `./x`, or a path containing `services`).
const SERVICE_SPECIFIER = /(^|\/)services(\/|$)/

// Who may import domain (usecases/ and domain/ itself)
const DOMAIN_IMPORTER = /(^|[\\/])app[\\/]api[\\/](usecases|domain)[\\/]/
// Whether a resolved path is inside app/api/domain
const DOMAIN_PATH = /(^|[\\/])app[\\/]api[\\/]domain([\\/]|$)/

// ---------------------------------------------------------------------------
// Reading method chains
// ---------------------------------------------------------------------------

// Walk a chain like `z.string().min(1).meta({...})` from the outside in, down to its root.
//   calls: the methods called, outermost first. e.g. [meta, min, string]
//   root:  the name of the root identifier. e.g. 'z' (null when the root is not an identifier)
function readChain(node) {
  const calls = []
  let current = node
  while (current) {
    if (current.type === 'CallExpression') {
      const { callee } = current
      if (callee.type === 'MemberExpression' && callee.property.type === 'Identifier') {
        calls.push({ name: callee.property.name, args: current.arguments })
      }
      current = callee
    } else if (current.type === 'MemberExpression') {
      current = current.object
    } else {
      break
    }
  }
  const root = current?.type === 'Identifier' ? current.name : null
  return { calls, root }
}

function chainMethodNames(node) {
  return readChain(node).calls.map((call) => call.name)
}

// The first argument of the first (outermost) `.name(...)` call found in the chain.
function chainCallArgument(node, name) {
  return readChain(node).calls.find((call) => call.name === name)?.args[0] ?? null
}

function asObjectExpression(node) {
  return node?.type === 'ObjectExpression' ? node : null
}

// Find a `{ key: ... }` property. String keys such as `'key': ...` are not matched.
function findProperty(object, key) {
  return (
    object.properties.find(
      (property) =>
        property.type === 'Property' &&
        property.key.type === 'Identifier' &&
        property.key.name === key,
    ) ?? null
  )
}

// Strip the export from `export const X = ...` / `export type X = ...`.
function unwrapExport(statement) {
  return statement.type === 'ExportNamedDeclaration' ? statement.declaration : statement
}

// ---------------------------------------------------------------------------
// Detecting schema definitions
// ---------------------------------------------------------------------------

// Methods called on z that do not build a schema.
// `const result = z.safeParse(S, x)` is a validation result, not a schema.
const NON_FACTORY = new Set([
  'safeParse',
  'parse',
  'safeParseAsync',
  'parseAsync',
  'decode',
  'encode',
  'safeDecode',
  'safeEncode',
  'flattenError',
  'treeifyError',
  'prettifyError',
  'formatError',
  'toJSONSchema',
  'config',
  'getGlobalConfig',
  'setGlobalConfig',
])

// Methods that derive a new schema from an existing one (`Base.extend({...})` etc.).
const DERIVATION_METHODS = new Set([
  'extend',
  'safeExtend',
  'omit',
  'pick',
  'partial',
  'required',
  'merge',
  'catchall',
  'strict',
  'passthrough',
  'strip',
])

// True when the initializer defines a schema: one of the following, without safeParse and friends.
//   - starts from z: `z.object({...})`
//   - derives from a PascalCase variable: `Base.extend({...})`
//     (without this, logic-camel-case would wrongly flag PascalCase derived schemas)
// The import name is not checked: this codebase never names zod anything but z.
function isSchemaInit(init) {
  if (init?.type !== 'CallExpression') return false
  const { calls, root } = readChain(init)
  const names = calls.map((call) => call.name)
  const fromFactory = root === 'z'
  const derived =
    root !== null && PASCAL_CASE.test(root) && names.some((name) => DERIVATION_METHODS.has(name))
  return (fromFactory || derived) && !names.some((name) => NON_FACTORY.has(name))
}

// True when the statement declares a schema (`const X = z...` / `export const X = z...`).
function isSchemaStatement(statement) {
  const declaration = unwrapExport(statement)
  if (declaration?.type !== 'VariableDeclaration') return false
  return declaration.declarations.some(
    (declarator) => declarator.id.type === 'Identifier' && isSchemaInit(declarator.init),
  )
}

// The `{...}` of z.object, even with `.readonly()` etc. chained after it.
// For a derived schema `Base.extend({...})`, the added properties count as the shape.
function objectShape(init) {
  return asObjectExpression(chainCallArgument(init, 'object') ?? chainCallArgument(init, 'extend'))
}

// Visit, in order, the properties of `{ a: z.string(), ... }` whose value is a schema.
function eachSchemaProperty(shape, visit) {
  for (const property of shape.properties) {
    if (
      property.type === 'Property' &&
      property.key.type === 'Identifier' &&
      isSchemaInit(property.value)
    ) {
      visit(property)
    }
  }
}

// ---------------------------------------------------------------------------
// Detecting documentation (meta)
// ---------------------------------------------------------------------------

const DOC_KEYS = new Set(['description', 'example', 'examples'])

// True when meta has description / example / examples.
// When it is not an object literal (a variable, etc.) its contents cannot be read, so it counts as true.
function hasDocKey(node) {
  return (
    node?.type !== 'ObjectExpression' ||
    node.properties.some(
      (property) =>
        property.type === 'Property' &&
        property.key.type === 'Identifier' &&
        DOC_KEYS.has(property.key.name),
    )
  )
}

// The documentation status of a schema.
//   'ok'         documented
//   'missing'    no .meta / .describe
//   'empty-meta' meta exists but has no description / example / examples
function docStatus(init) {
  const methods = chainMethodNames(init)
  if (methods.includes('describe')) return 'ok'
  if (!methods.includes('meta')) return 'missing'
  return hasDocKey(chainCallArgument(init, 'meta')) ? 'ok' : 'empty-meta'
}

// ---------------------------------------------------------------------------
// Detecting examples (schema-example / schema-example-type)
// ---------------------------------------------------------------------------

// Method names for each kind of schema.
const KIND_METHODS = {
  object: ['object', 'strictObject', 'looseObject', 'record', 'partialRecord'],
  array: ['array', 'tuple'],
  string: [
    'string',
    'cuid',
    'cuid2',
    'uuid',
    'guid',
    'ulid',
    'nanoid',
    'xid',
    'ksuid',
    'email',
    'url',
    'httpUrl',
    'emoji',
    'base64',
    'base64url',
    'jwt',
    'hex',
    'ipv4',
    'ipv6',
    'cidrv4',
    'cidrv6',
    'hostname',
    'e164',
    'iso',
  ],
  number: ['number', 'int', 'int32', 'uint32', 'float32', 'float64', 'safeInt', 'bigint'],
  boolean: ['boolean'],
  enum: ['enum', 'nativeEnum'],
  literal: ['literal'],
}

// Kinds whose example cannot be written as a literal (File, unions, ...). The example rules skip them.
const OPAQUE_METHODS = [
  'any',
  'unknown',
  'never',
  'void',
  'null',
  'undefined',
  'nan',
  'symbol',
  'date',
  'file',
  'blob',
  'instanceof',
  'custom',
  'union',
  'discriminatedUnion',
  'intersection',
  'lazy',
  'map',
  'set',
  'promise',
  'function',
  'json',
  'stringbool',
  'templateLiteral',
  'preprocess',
]

// Method name -> kind (null for the skipped kinds).
const KIND_BY_METHOD = new Map([
  ...Object.entries(KIND_METHODS).flatMap(([kind, names]) => names.map((name) => [name, kind])),
  ...OPAQUE_METHODS.map((name) => [name, null]),
])

// The kind of a schema: walk the chain from the outside and take the first method that decides the kind.
//   z.string().array()            -> 'array' (not string)
//   z.string().brand().optional() -> 'string'
// transform / pipe / codec change the output type, so they are not classified (null).
function schemaKind(init) {
  const names = chainMethodNames(init)
  if (names.some((name) => ['transform', 'pipe', 'codec'].includes(name))) return null
  const name = names.find((method) => KIND_BY_METHOD.has(method))
  return name === undefined ? null : KIND_BY_METHOD.get(name)
}

// The kind of the value written as the example. null for what cannot be read (variables, calls, ...).
function exampleKind(node) {
  if (!node) return null
  if (node.type === 'Literal') {
    if (typeof node.value === 'string') return 'string'
    if (typeof node.value === 'number' || typeof node.value === 'bigint') return 'number'
    if (typeof node.value === 'boolean') return 'boolean'
    return null
  }
  // A negative number (-1) is a UnaryExpression.
  if (node.type === 'UnaryExpression' && node.argument.type === 'Literal') {
    return typeof node.argument.value === 'number' ? 'number' : null
  }
  // A template literal without `${...}` is a plain string.
  if (node.type === 'TemplateLiteral') return node.expressions.length === 0 ? 'string' : null
  if (node.type === 'ArrayExpression') return 'array'
  if (node.type === 'ObjectExpression') return 'object'
  return null
}

// Methods that make a property optional.
const OPTIONAL_METHODS = new Set([
  'optional',
  'exactOptional',
  'nullish',
  'default',
  'prefault',
  'catch',
])

// The members of `z.enum(['a', 'b'])`. null when not written as an array literal.
function enumMembers(init) {
  const argument = chainCallArgument(init, 'enum')
  if (argument?.type !== 'ArrayExpression') return null
  return argument.elements
    .filter((element) => element?.type === 'Literal' && typeof element.value === 'string')
    .map((element) => element.value)
}

function metaObject(init) {
  return asObjectExpression(chainCallArgument(init, 'meta'))
}

// Visit a zod schema declaration and the properties of its z.object, in order.
// visit(schema expression, node to report on, display name)
function eachZodSchema(declarator, visit) {
  if (declarator.id.type !== 'Identifier' || !isSchemaInit(declarator.init)) return
  const name = declarator.id.name
  visit(declarator.init, declarator.id, name)
  const shape = objectShape(declarator.init)
  if (shape === null) return
  eachSchemaProperty(shape, (property) => {
    visit(property.value, property.key, `${name}.${property.key.name}`)
  })
}

// ---------------------------------------------------------------------------
// Node positions
// ---------------------------------------------------------------------------

// Whether the range of a lies within the range of b.
function within(a, b) {
  return a.range[0] >= b.range[0] && a.range[1] <= b.range[1]
}

// Effect methods that chain expressions where yield* and if would do (effect-generator-style).
const EFFECT_COMBINATORS = new Set([
  'tap',
  'tapError',
  'tapErrorTag',
  'flatMap',
  'andThen',
  'map',
  'mapError',
  'as',
  'zip',
  'zipWith',
  'zipLeft',
  'zipRight',
  'orElse',
  'orElseSucceed',
  'match',
  'matchEffect',
])

// Return xxx of `Effect.xxx` (null otherwise).
function effectMethod(callee) {
  if (
    callee?.type === 'MemberExpression' &&
    !callee.computed &&
    callee.object.type === 'Identifier' &&
    callee.object.name === 'Effect' &&
    callee.property.type === 'Identifier'
  ) {
    return callee.property.name
  }
  return null
}

// The body of the TSDoc (/** … */) right before an export statement, or null.
// So that a plain /* … */ comment right before it does not make us pick up the TSDoc of an earlier function,
// check that the /** found closes exactly right before the export statement.
function leadingTsdoc(context, node) {
  const before = context.sourceCode.text.slice(0, node.range[0]).trimEnd()
  if (!before.endsWith('*/')) return null
  const open = before.lastIndexOf('/**')
  if (open === -1) return null
  if (before.indexOf('*/', open + 3) !== before.length - 2) return null
  return before.slice(open)
}

// The names of exported functions (function declarations, or consts holding a function) with the export statement node.
function exportedFunctions(node) {
  const declaration = node.declaration
  if (declaration?.type === 'FunctionDeclaration' && declaration.id)
    return [{ name: declaration.id.name, node }]
  if (declaration?.type === 'VariableDeclaration') {
    return declaration.declarations
      .filter(
        (d) =>
          d.id.type === 'Identifier' &&
          (d.init?.type === 'ArrowFunctionExpression' ||
            d.init?.type === 'FunctionExpression' ||
            d.id.typeAnnotation),
      )
      .map((d) => ({ name: d.id.name, node }))
  }
  return []
}

// True when there is a blank line between two statements.
// Line-number differences cannot tell (a comment line in between also gives a difference of 2), so look at the text.
function hasBlankLineBetween(text, previous, current) {
  const [, from] = previous.range
  const [to] = current.range
  if (to <= from) return true
  // The start is the rest of previous's line and the end is the start of current's line, so only look at the lines in between.
  const lines = text.slice(from, to).split('\n').slice(1, -1)
  return lines.some((line) => line.trim() === '')
}

// ---------------------------------------------------------------------------
// Rules
// ---------------------------------------------------------------------------

const plugin = {
  meta: { name: 'custom' },
  rules: {
    // =========================================================================
    // 1. Make the contract (Zod schemas) readable by people and AI
    // =========================================================================

    // Why: tell schemas and ordinary variables apart by name. A schema names a shape, so it is PascalCase like a type.
    //   NG: const userSchema = z.object({ name: z.string() })
    //   OK: const User = z.object({ name: z.string() })
    // Why: the valibot schemas of the forms document themselves the way the zod contract does
    //       (custom/schema-meta), so what a field holds, and a sample value, sit next to its checks.
    //       A schema documents itself with `v.pipe(schema, ...checks, v.description(...), v.examples([...]))`.
    //       Checked: a schema assigned to a variable, an object property, or passed anywhere else
    //       (e.g. useForm({ schema })). Not checked: the schema that a v.pipe wraps (the pipe is
    //       documented instead), schemas nested in another schema call (v.array(v.string())),
    //       and a reference to an already declared schema (`email: EmailSchema`).
    //   NG: const NameSchema = v.pipe(v.string(), v.nonEmpty())
    //   NG: v.object({ name: v.string() })
    //   OK: v.object({ name: v.pipe(v.string(), v.description('Display name'), v.examples(['Alice'])) })
    'valibot-meta': {
      meta: { docs: { description: 'valibot schemas must pipe v.description and v.examples' } },
      create(context) {
        const SCHEMAS = new Set([
          'any',
          'array',
          'bigint',
          'boolean',
          'date',
          'enum',
          'literal',
          'looseObject',
          'nullable',
          'nullish',
          'number',
          'object',
          'optional',
          'picklist',
          'pipe',
          'record',
          'strictObject',
          'string',
          'tuple',
          'union',
          'unknown',
          'variant',
        ])
        // Local names of `import * as v from 'valibot'`
        const namespaces = new Set()
        // `v.<name>(...)` -> name, or null when the call is not on a valibot namespace
        function valibotCall(node) {
          if (node?.type !== 'CallExpression') return null
          const { callee } = node
          if (
            callee.type !== 'MemberExpression' ||
            callee.computed ||
            callee.object.type !== 'Identifier' ||
            !namespaces.has(callee.object.name) ||
            callee.property.type !== 'Identifier'
          ) {
            return null
          }
          return callee.property.name
        }
        return {
          ImportDeclaration(node) {
            if (node.source.value !== 'valibot') return
            for (const specifier of node.specifiers) {
              if (specifier.type === 'ImportNamespaceSpecifier')
                namespaces.add(specifier.local.name)
            }
          },
          CallExpression(node) {
            const name = valibotCall(node)
            if (name === null || !SCHEMAS.has(name)) return
            const parent = node.parent
            // The schema a pipe wraps, or one nested in another schema: the outer call is checked.
            if (parent?.type === 'CallExpression' && valibotCall(parent) !== null) return
            const actions = name === 'pipe' ? node.arguments.map(valibotCall) : []
            const missing = ['description', 'examples'].filter(
              (action) => !actions.includes(action),
            )
            if (missing.length === 0) return
            context.report({
              node: node.callee.property,
              message: `This valibot schema must document itself: wrap it as \`v.pipe(schema, ...checks, v.description('...'), v.examples([...]))\` (missing: ${missing.map((action) => `v.${action}`).join(', ')}).`,
            })
          },
        }
      },
    },

    'schema-pascal-case': {
      meta: { docs: { description: 'zod schemas must be PascalCase' } },
      create(context) {
        return {
          VariableDeclarator(node) {
            if (node.id.type !== 'Identifier' || !isSchemaInit(node.init)) return
            if (PASCAL_CASE.test(node.id.name)) return
            context.report({
              node: node.id,
              message: `Schema \`${node.id.name}\` must be PascalCase (zod schemas are values that name a shape).`,
            })
          },
        }
      },
    },

    // Why: require a description on schemas. It goes straight into the generated docs.
    //   NG: const UserId = z.string()
    //   OK: const UserId = z.string().meta({ description: 'User ID', example: 'u_1' })
    // An empty .meta({}) is NG (description / example / examples is required).
    'schema-meta': {
      meta: { docs: { description: 'zod schemas must carry meta/example documentation' } },
      create(context) {
        return {
          VariableDeclarator(node) {
            if (node.id.type !== 'Identifier' || !isSchemaInit(node.init)) return
            const status = docStatus(node.init)
            if (status === 'ok') return
            const name = node.id.name
            const messages = {
              missing: `Schema \`${name}\` must document itself: chain \`.meta({ description, example })\` or \`.describe(...)\`.`,
              'empty-meta': `Schema \`${name}\`'s .meta() must contain \`description\`, \`example\` or \`examples\`.`,
            }
            context.report({ node: node.id, message: messages[status] })
          },
        }
      },
    },

    // Why: values that passed validation must not be modified afterwards.
    //       .readonly() on a container schema (z.object / z.array ...) types the parsed value as Readonly.
    //       .readonly() is shallow (one level), so add it to every nested object / array as well.
    //   NG: const UserSchema = z.object({ name: z.string() })
    //   NG: const UsersSchema = z.array(z.object({ name: z.string() })).readonly()   // missing on the inner z.object
    //   OK: const UsersSchema = z.array(z.object({ name: z.string() }).readonly()).readonly()
    //   OK: const UserIdSchema = z.string().meta({ description: 'User ID' })   // not a container, so not needed
    'schema-readonly': {
      meta: {
        docs: { description: 'zod container schemas must chain .readonly() at every level' },
      },
      create(context) {
        const CONTAINERS = new Set([
          'object',
          'strictObject',
          'looseObject',
          'array',
          'tuple',
          'record',
          'map',
          'set',
        ])
        // Collect the method names chained outward from `z.object(...)` (`.readonly().meta(...)` -> [readonly, meta])
        function chainedMethods(node) {
          const parent = node.parent
          if (
            parent?.type !== 'MemberExpression' ||
            parent.object !== node ||
            parent.property.type !== 'Identifier' ||
            parent.parent?.type !== 'CallExpression' ||
            parent.parent.callee !== parent
          ) {
            return []
          }
          return [parent.property.name, ...chainedMethods(parent.parent)]
        }
        return {
          CallExpression(node) {
            const { callee } = node
            if (
              callee.type !== 'MemberExpression' ||
              callee.computed ||
              callee.object.type !== 'Identifier' ||
              callee.object.name !== 'z' ||
              callee.property.type !== 'Identifier' ||
              !CONTAINERS.has(callee.property.name)
            ) {
              return
            }
            if (chainedMethods(node).includes('readonly')) return
            context.report({
              node: callee.property,
              message: `\`z.${callee.property.name}()\` must chain \`.readonly()\`, so the parsed value is typed Readonly and cannot be modified after validation. \`.readonly()\` is shallow: add it to every nested object / array as well.`,
            })
          },
        }
      },
    },

    // Why: require a description on each z.object property too. Readers of the generated docs look at the properties.
    //   NG: const User = z.object({ name: z.string() })
    //   OK: const User = z.object({
    //         name: z.string().meta({ description: 'Display name', example: 'Taro' }),
    //       })
    'schema-property-meta': {
      meta: { docs: { description: 'object schema properties document themselves' } },
      create(context) {
        return {
          VariableDeclarator(node) {
            if (node.id.type !== 'Identifier' || !isSchemaInit(node.init)) return
            const shape = objectShape(node.init)
            if (shape === null) return
            eachSchemaProperty(shape, (property) => {
              if (docStatus(property.value) === 'ok') return
              context.report({
                node: property.key,
                message: `Property \`${property.key.name}\` of \`${node.id.name}\` must document itself: chain \`.meta({ description, example })\` or \`.describe(...)\` onto it. The property is what the reader of the generated docs actually sees.`,
              })
            })
          },
        }
      },
    },

    // Why: always show a real example value. A description alone does not tell what value to send.
    //   NG: feed: z.string().meta({ description: 'Feed name' })
    //   OK: feed: z.string().meta({ description: 'Feed name', example: 'tech' })
    // Only string / number / boolean / enum. For object / array, write the examples on the inner properties.
    'schema-example': {
      meta: { docs: { description: 'schemas show a concrete example value' } },
      create(context) {
        return {
          VariableDeclarator(node) {
            eachZodSchema(node, (init, reportNode, label) => {
              const kind = schemaKind(init)
              if (!['string', 'number', 'boolean', 'enum'].includes(kind)) return
              // When .meta() is missing, schema-meta / schema-property-meta report it.
              const meta = metaObject(init)
              if (meta === null) return
              if (findProperty(meta, 'example') || findProperty(meta, 'examples')) return
              context.report({
                node: reportNode,
                message: `\`${label}\` must show a value: add \`example\` (or \`examples\`) to its .meta(). A description alone leaves the reader guessing what a real value looks like — write the value they would actually send.`,
              })
            })
          },
        }
      },
    },

    // Why: prevent examples that do not match the type. A wrong example confuses the reader more than no example.
    //   NG: tags: z.array(z.string()).meta({ example: 'news' })
    //   NG: status: z.enum(['draft', 'published']).meta({ example: 'deleted' })
    //   OK: tags: z.array(z.string()).meta({ example: ['news'] })
    // Examples that cannot be read statically (variables, calls) are skipped.
    'schema-example-type': {
      meta: { docs: { description: 'the example matches the schema it documents' } },
      create(context) {
        return {
          VariableDeclarator(node) {
            eachZodSchema(node, (init, _reportNode, label) => {
              const meta = metaObject(init)
              if (meta === null) return
              const example = findProperty(meta, 'example')
              if (example === null) return
              const kind = schemaKind(init)
              const written = exampleKind(example.value)
              // Say nothing when either side cannot be read, or for literals.
              if (kind === null || written === null || kind === 'literal') return
              if (kind === 'enum') {
                if (written !== 'string') {
                  context.report({
                    node: example.value,
                    message: `\`${label}\` is an enum but its example is a ${written}. Write one of the members.`,
                  })
                  return
                }
                const members = enumMembers(init)
                if (members !== null && !members.includes(example.value.value)) {
                  context.report({
                    node: example.value,
                    message: `\`${label}\`'s example '${example.value.value}' is not one of [${members.join(', ')}].`,
                  })
                }
                return
              }
              if (kind !== written) {
                context.report({
                  node: example.value,
                  message: `\`${label}\` is a ${kind} schema but its example is a ${written}. An example that cannot parse against its own schema is worse than none — it teaches the reader the wrong shape.`,
                })
              }
            })
          },
        }
      },
    },

    // Why: keep an object example in line with the schema's properties. When a property is added or the shape changes,
    //       the example must not stay stale (a stale example teaches the reader the old shape).
    //   NG: z.object({ ip: z.string(), userAgent: z.string().nullable() }).meta({ example: { ip: '203.0.113.1' } })   // userAgent is missing
    //   NG: z.object({ code: z.object({ kind: … }) }).meta({ example: { code: '123456' } })                            // wrong shape
    //   NG: z.object({ ip: z.string() }).meta({ example: { ip: '203.0.113.1', port: 443 } })                           // port is not in the schema
    //   OK: the example's keys match the properties (optional properties may be left out)
    // Spreads and variables cannot be read statically and are skipped, as are properties whose kind cannot be decided (dates, File, unions ...).
    'schema-example-shape': {
      meta: { docs: { description: 'an object example has the same properties as its schema' } },
      create(context) {
        return {
          VariableDeclarator(node) {
            eachZodSchema(node, (init, _reportNode, label) => {
              if (schemaKind(init) !== 'object') return
              const shape = asObjectExpression(chainCallArgument(init, 'object'))
              const example = asObjectExpression(
                (metaObject(init) && findProperty(metaObject(init), 'example'))?.value,
              )
              if (shape === null || example === null) return
              const readable = (object) =>
                object.properties.every(
                  (property) => property.type === 'Property' && property.key.type === 'Identifier',
                )
              if (!readable(shape) || !readable(example)) return
              for (const property of shape.properties) {
                const written = findProperty(example, property.key.name)
                const names = chainMethodNames(property.value)
                const kind = isSchemaInit(property.value) ? schemaKind(property.value) : null
                if (written === null) {
                  // Optional properties, and ones whose example cannot be a literal (File, AbortSignal, unions with undefined ...), are not required.
                  if (kind === null || names.some((name) => OPTIONAL_METHODS.has(name))) continue
                  context.report({
                    node: example,
                    message: `\`${label}\`'s example has no \`${property.key.name}\`, but the schema requires it. Add it to the example (an example that cannot parse against its own schema teaches the reader the old shape).`,
                  })
                  continue
                }
                const writtenKind = exampleKind(written.value)
                if (kind === null || writtenKind === null || kind === 'literal') continue
                if (kind === 'enum' ? writtenKind !== 'string' : kind !== writtenKind) {
                  context.report({
                    node: written.value,
                    message: `\`${label}.${property.key.name}\` is a ${kind} schema but the example writes a ${writtenKind}. Update the example to the current shape.`,
                  })
                }
              }
              for (const property of example.properties) {
                if (findProperty(shape, property.key.name) !== null) continue
                context.report({
                  node: property.key,
                  message: `\`${label}\`'s example has \`${property.key.name}\`, which is not a property of the schema. Remove it or rename it to the current property.`,
                })
              }
            })
          },
        }
      },
    },

    // Why: make the boundary between schemas visible. Written back to back, the .meta(...) lines run together.
    //   NG: const UserId = z.string().meta({ example: 'u_1' })
    //       const UserName = z.string().meta({ example: 'Taro' })
    //   OK: one blank line between the two lines above
    // A `type User = z.infer<typeof User>` right after belongs with the schema, so it needs no blank line.
    // A comment line alone is not a separator (a blank line is required).
    'schema-blank-line': {
      meta: { docs: { description: 'schema declarations are separated by a blank line' } },
      create(context) {
        return {
          Program(node) {
            const text = context.sourceCode.text
            const body = node.body ?? []
            for (let index = 1; index < body.length; index++) {
              const previous = body[index - 1]
              const current = body[index]
              if (!isSchemaStatement(previous) && !isSchemaStatement(current)) continue
              // A `type X = z.infer<typeof X>` right after belongs with the schema, so it needs no blank line
              if (unwrapExport(current)?.type === 'TSTypeAliasDeclaration') continue
              if (hasBlankLineBetween(text, previous, current)) continue
              context.report({
                node: current,
                message:
                  'Put a blank line between schema declarations. Chained schemas run together into one wall of `.meta(...)` lines, and the reader cannot see where one shape ends and the next begins.',
              })
            }
          },
        }
      },
    },

    // =========================================================================
    // 2. Consistent names and placement
    // =========================================================================

    // Why: name non-schema variables and functions in camelCase. PascalCase stays the mark of a schema (a shape).
    //   NG: const BadName = 1
    //   NG: function CreateUser() {}
    //   OK: const userName = 'Taro' / function createUser() {} / const MAX_SIZE = 10 (a constant)
    // Names such as *UseCase are left to layer-suffix-pascal-case.
    'logic-camel-case': {
      meta: { docs: { description: 'application logic must be camelCase' } },
      create(context) {
        function check(id) {
          if (LAYER_SUFFIX.test(id.name)) return
          if (CAMEL_CASE.test(id.name) || UPPER_SNAKE.test(id.name)) return
          context.report({
            node: id,
            message: `\`${id.name}\` must be camelCase (application logic) or UPPER_SNAKE (constants).`,
          })
        }
        return {
          VariableDeclarator(node) {
            if (node.id.type === 'Identifier' && !isSchemaInit(node.init)) check(node.id)
          },
          FunctionDeclaration(node) {
            if (node.id) check(node.id)
          },
        }
      },
    },

    // Why: write layer names (*UseCase / *Service / *Domain) consistently, so a layer object is recognizable at a glance.
    //   NG: const todoService = { ... }
    //   OK: const TodoService = { ... }
    'layer-suffix-pascal-case': {
      meta: { docs: { description: '*UseCase/*Service/*Domain names start uppercase' } },
      create(context) {
        function check(id) {
          if (!LAYER_SUFFIX.test(id.name) || /^[A-Z]/.test(id.name)) return
          context.report({
            node: id,
            message: `\`${id.name}\` ends with a layer suffix and must start with an uppercase letter.`,
          })
        }
        return {
          VariableDeclarator(node) {
            if (node.id.type === 'Identifier') check(node.id)
          },
          FunctionDeclaration(node) {
            if (node.id) check(node.id)
          },
          ClassDeclaration(node) {
            if (node.id) check(node.id)
          },
          // Import aliases such as `import * as postService from '@/app/api/services'` are checked too
          ImportNamespaceSpecifier(node) {
            check(node.local)
          },
          ImportSpecifier(node) {
            check(node.local)
          },
          ImportDefaultSpecifier(node) {
            check(node.local)
          },
        }
      },
    },

    // Why: name a layer barrel alias (@/app/api/services ...) after the module that actually defines the function.
    //       The alias tells the reader which module the function comes from; a mismatched alias is a lie.
    //   NG: import * as Services from '@/app/api/services'        (no module name)
    //   NG: AuthService.createFollow(...)                         (createFollow lives in services/users.ts)
    //   OK: import * as UserService from '@/app/api/services' → UserService.createFollow(...)
    //   The alias <Name><Layer> maps to app/api/<layer>/<name>.ts or <name>s.ts (PostService -> services/posts.ts).
    'layer-namespace-alias': {
      meta: {
        docs: {
          description: 'layer barrel aliases must name the module that defines the function',
        },
      },
      create(context) {
        const filename = context.filename
        if (TEST_FILE.test(filename)) return {}
        const apiRoot = /^(.*[\\/]app[\\/]api)[\\/]/.exec(filename)?.[1]
        if (apiRoot === undefined) return {}
        const aliases = new Map()
        return {
          ImportDeclaration(node) {
            const layer = LAYER_BARRELS.find((barrel) => barrel.specifier === node.source.value)
            if (layer === undefined) return
            for (const specifier of node.specifiers) {
              if (specifier.type !== 'ImportNamespaceSpecifier') continue
              const name = specifier.local.name
              if (!name.endsWith(layer.suffix) || name === layer.suffix) {
                context.report({
                  node: specifier,
                  message: `Name the alias after the module: \`import * as <Module>${layer.suffix} from '${layer.specifier}'\` (e.g. \`Post${layer.suffix}\` for app/api/${layer.dir}/posts.ts).`,
                })
                continue
              }
              const base = name.slice(0, -layer.suffix.length)
              const stem = base.charAt(0).toLowerCase() + base.slice(1)
              const file = [stem, `${stem}s`]
                .map((candidate) => resolve(apiRoot, layer.dir, `${candidate}.ts`))
                .find((candidate) => existsSync(candidate))
              if (file === undefined) {
                context.report({
                  node: specifier,
                  message: `\`${name}\` does not match a module: expected app/api/${layer.dir}/${stem}.ts or ${stem}s.ts.`,
                })
                continue
              }
              aliases.set(name, file)
            }
          },
          MemberExpression(node) {
            if (
              node.computed ||
              node.object.type !== 'Identifier' ||
              node.property.type !== 'Identifier'
            )
              return
            const file = aliases.get(node.object.name)
            if (file === undefined || moduleExports(file).has(node.property.name)) return
            context.report({
              node,
              message: `\`${node.object.name}.${node.property.name}\` is not exported from ${relative(dirname(dirname(apiRoot)), file)}. Import it under the alias of the module that defines it.`,
            })
          },
        }
      },
    },

    // =========================================================================
    // 3. Layers and boundaries (handler -> usecase -> service, the HTTP edge)
    // =========================================================================

    // Why: prevent usecases from depending on each other. Calling each other invites cycles, and reading one means reading the other.
    //   NG: // app/api/usecases/create-user.ts
    //       import { getUser } from './get-user'
    //   OK: import * as UserService from '@/app/api/services' (move the shared part into a service / domain)
    // usecases/index.ts (which only re-exports) and tests are skipped.
    'no-usecase-to-usecase': {
      meta: { docs: { description: 'a usecase may not depend on another usecase' } },
      create(context) {
        // Only look at modules directly under usecases/ (excluding index.ts and tests)
        const filename = context.filename
        if (
          !USECASE_MODULE.test(filename) ||
          USECASE_BARREL.test(filename) ||
          TEST_FILE.test(filename)
        ) {
          return {}
        }
        function check(node) {
          const source = node.source?.value
          if (typeof source !== 'string') return
          if (!source.startsWith('./') && !USECASE_SPECIFIER.test(source)) return
          context.report({
            node: node.source,
            message: `A usecase may not import another usecase (\`${source}\`). Usecases sit side by side, each one owning a request end to end: let two of them call each other and the layer stops being a layer - a cycle through the barrel, and no way to read one without reading the other. Inline the few lines you need at the call site, or push the shared part down into a service (I/O) or domain (a pure decision).`,
          })
        }
        return {
          ImportDeclaration: check,
          ExportNamedDeclaration: check,
          ExportAllDeclaration: check,
        }
      },
    },

    // Why: services must not call each other. A service is a part that touches one piece of I/O (a table, R2, JWT ...),
    //       and combining them is the usecase's job. A service that calls another service hides what happens from the usecase.
    //   NG: services/posts.ts: import { readUser } from './users'
    //   NG: services/posts.ts: import * as UserService from '@/app/api/services'
    //   OK: usecases/posts.ts calls PostService and UserService in turn
    'no-service-to-service': {
      meta: { docs: { description: 'a service may not depend on another service' } },
      create(context) {
        // Only look at modules directly under services/ (excluding index.ts and tests)
        const filename = context.filename
        if (
          !SERVICE_MODULE.test(filename) ||
          SERVICE_BARREL.test(filename) ||
          TEST_FILE.test(filename)
        )
          return {}
        function check(node) {
          const source = node.source?.value
          if (typeof source !== 'string') return
          if (!source.startsWith('./') && !SERVICE_SPECIFIER.test(source)) return
          context.report({
            node: node.source,
            message: `A service may not import another service (\`${source}\`). Each service touches one piece of I/O; combining them is the usecase's job. Call both services from the usecase instead, so reading the usecase shows everything that happens.`,
          })
        }
        return {
          ImportDeclaration: check,
          ExportNamedDeclaration: check,
          ExportAllDeclaration: check,
        }
      },
    },

    // Why: only usecases use domain (pure decisions), so where decisions are applied is gathered in one place: the usecase.
    //       Calling domain from handlers, services, middleware or the frontend leaks decisions out of the layer.
    //       The frontend only uses the API's results (the types of the generated hooks) and leaves decisions to the server.
    //   NG: handlers/posts.ts / services/posts.ts / middleware/index.ts: import * as PostDomain from '@/app/api/domain'
    //   NG: islands/post.tsx: import { makePost } from '@/app/api/domain' (import type is not allowed either)
    //   OK: usecases/posts.ts: import * as PostDomain from '@/app/api/domain'
    //   OK: domain/post.ts: import * as UserDomain from './user'
    // Relative paths (../domain etc.) are resolved too. Tests are skipped.
    'domain-only-from-usecases': {
      meta: { docs: { description: 'only usecases (and domain itself) may import domain' } },
      create(context) {
        const filename = context.filename
        if (DOMAIN_IMPORTER.test(filename) || TEST_FILE.test(filename)) return {}
        // The app root, which the `@/*` alias points at (the folder that contains app/)
        const projectRoot = /^(.*)[\\/]app[\\/]/.exec(filename)?.[1]
        function resolveSpecifier(source) {
          if (source.startsWith('.')) return resolve(dirname(filename), source)
          if (source.startsWith('@/') && projectRoot) return resolve(projectRoot, source.slice(2))
          return undefined
        }
        function check(node) {
          const source = node.source?.value
          if (typeof source !== 'string') return
          const resolved = resolveSpecifier(source)
          if (resolved === undefined || !DOMAIN_PATH.test(resolved)) return
          context.report({
            node: node.source,
            message: `Only usecases may import domain (\`${source}\`). Domain holds the pure decisions, and the usecase is the one place that applies them: handlers translate HTTP, services do I/O, and the frontend only uses the API's results. Move the call into the usecase.`,
          })
        }
        return {
          ImportDeclaration: check,
          ExportNamedDeclaration: check,
          ExportAllDeclaration: check,
          ImportExpression(node) {
            if (node.source.type === 'Literal') check(node)
          },
        }
      },
    },

    // Why: a handler calls at most one usecase, so "one request = one usecase" is clear when reading top-down.
    //       Once a handler combines usecases, decisions leak into it. Combine them inside a usecase.
    //   NG: const user = await UserUseCase.readUser(...); const posts = await PostUseCase.readPosts(...)
    //   OK: return Effect.runPromise(Effect.matchEffect(PostUseCase.readPosts({ ... }), { ... }))
    // Handlers that call no usecase (e.g. a logout that only clears a cookie) are allowed.
    'handler-one-usecase': {
      meta: { docs: { description: 'a handler may call at most one usecase' } },
      create(context) {
        if (TEST_FILE.test(context.filename)) return {}
        const handlers = []
        return {
          ExportNamedDeclaration(node) {
            if (node.declaration?.type !== 'VariableDeclaration') return
            for (const declarator of node.declaration.declarations) {
              if (declarator.init) handlers.push({ declarator, calls: new Set() })
            }
          },
          CallExpression(node) {
            const callee = node.callee
            if (
              callee.type !== 'MemberExpression' ||
              callee.computed ||
              callee.object.type !== 'Identifier' ||
              !callee.object.name.endsWith('UseCase') ||
              callee.property.type !== 'Identifier'
            ) {
              return
            }
            const name = `${callee.object.name}.${callee.property.name}`
            for (const handler of handlers)
              if (within(node, handler.declarator)) handler.calls.add(name)
          },
          'Program:exit'() {
            for (const { declarator, calls } of handlers) {
              if (calls.size <= 1) continue
              context.report({
                node: declarator.id,
                message: `This handler calls ${calls.size} usecases (${[...calls].join(', ')}). One request is one usecase: combine them inside a single usecase so the handler only maps its result to HTTP.`,
              })
            }
          },
        }
      },
    },

    // Why: do not represent "no value" with an empty string. Passing '' along makes the receiver rely on
    //       "an empty string will fail somewhere", and the missing case can no longer be read from the code.
    //   NG: createTotpSetup({ mfaToken: getCookie(c, 'mfa') ?? '' })   // relies on '' failing validation
    //   OK: check it in middleware and return 401 there; pass only checked values (userId) to the usecase
    //   OK: getCookie(c, 'refresh') ?? null                              // the receiver handles null by type
    // Enabled only for handlers / usecases / middleware in the config (domain / services handle HTML and header strings and are skipped).
    'no-empty-string-fallback': {
      meta: { docs: { description: 'do not turn a missing value into an empty string' } },
      create(context) {
        return {
          LogicalExpression(node) {
            if (node.operator !== '??') return
            if (node.right.type !== 'Literal' || node.right.value !== '') return
            context.report({
              node: node.right,
              message:
                "Do not replace a missing value with `''`. Check for it where it enters (middleware / handler) and fail there, or pass `null` so the receiver handles it by type. An empty string hides the missing case behind whatever the receiver happens to do with it.",
            })
          },
        }
      },
    },

    // Why: write Effect so it reads like async / await (yield* and if inside Effect.gen).
    //       Chaining tap / flatMap / map in a pipe does not read top to bottom and hides branches inside expressions.
    //   NG: Effect.succeed(key).pipe(Effect.tap((key) => upload(key)), Effect.tapError(() => cleanup()))
    //   NG: read().pipe(Effect.catch((error) => Effect.logError('x', error.cause).pipe(Effect.as(null))))
    //   OK: const result = yield* Effect.result(read())
    //       if (Result.isFailure(result)) { yield* Effect.logError('x', result.failure.cause); return null }
    // `.pipe(Effect.catch((error) => Effect.logError(...)))` (log the failure and keep going) is a single step and is fine.
    // Enabled only for usecases / services / middleware in the config (handlers turn results into responses with matchEffect).
    'effect-generator-style': {
      meta: { docs: { description: 'write Effect with yield* in Effect.gen, not combinators' } },
      create(context) {
        return {
          CallExpression(node) {
            const method = effectMethod(node.callee)
            if (method === null || !EFFECT_COMBINATORS.has(method)) return
            context.report({
              node: node.callee,
              message: `Do not use \`Effect.${method}\`. Write the steps in \`Effect.gen(function* () { ... })\` with \`yield*\` and plain \`if\` (to branch on failure: \`const r = yield* Effect.result(...)\` then \`if (Result.isFailure(r))\`), so the code reads top to bottom like async / await.`,
            })
          },
        }
      },
    },

    // Why: run Effects (runPromise / runSync) only at the HTTP edge.
    //       Running one inside a usecase or service lets a failure escape midway without ever being in the type.
    //   NG: usecases/posts.ts: const post = await Effect.runPromise(PostService.readPost(...))
    //   OK: usecases/posts.ts: const post = yield* PostService.readPost(...)
    //   OK: handlers/posts.ts: return Effect.runPromise(Effect.matchEffect(...))
    // Allowed in: handlers/, middleware/, api/index.ts (logging in app.onError). Tests are skipped too.
    'effect-run-at-edge': {
      meta: {
        docs: {
          description: 'run Effects only at the HTTP edge (handlers, middleware, api/index.ts)',
        },
      },
      create(context) {
        const filename = context.filename
        if (TEST_FILE.test(filename) || EFFECT_EDGE.test(filename)) return {}
        return {
          CallExpression(node) {
            const method = effectMethod(node.callee)
            if (method?.startsWith('run')) {
              context.report({
                node,
                message: `\`Effect.${method}\` outside the HTTP edge. Return the Effect and compose it with \`yield*\`; only handlers, middleware and api/index.ts run Effects, so every failure stays in the type until a handler maps it to a status.`,
              })
            }
          },
        }
      },
    },

    // Why: one way to write the returned JSON for success, and one for errors.
    //       Success returns the usecase's value, so validate it with the contract (the schema generated from main.tsp).
    //       Without the parse, JSON that drifted from the contract goes out as is. If it drifted, parse throws and app.onError turns it into a 500.
    //       Errors (problems) are built from constants, so do not parse them: write `{ … } as const` and let the route types check them.
    //   NG: return c.json(post, 200)
    //   NG: return c.json(NotFoundProblemSchema.parse({ … }), 404)
    //   NG: return c.json({ type: '/problems/not-found', … }, 404)   // no as const
    //   NG: const body = NotFoundProblemSchema.parse({ … })          // problems are never parsed, wherever it is written
    //   OK: return c.json(PostSchema.parse(post), 200)
    //   OK: return c.json(getRoute.responses[200].content['application/json'].schema.parse(body), 200)  // an unnamed schema
    //   OK: return c.json({ type: '/problems/not-found', … } as const, 404)
    // Enabled for handlers / middleware / api/index.ts in the config.
    'handler-response-parse': {
      meta: {
        docs: {
          description:
            'success responses are parsed with a generated schema; problem responses are `{ … } as const`',
        },
      },
      create(context) {
        if (TEST_FILE.test(context.filename)) return {}
        // XxxSchema.parse(...), or a schema inside the route (getRoute.responses[200].content[...].schema.parse(...))
        function isSchemaParse(node) {
          if (
            node?.type !== 'CallExpression' ||
            node.callee.type !== 'MemberExpression' ||
            node.callee.computed ||
            node.callee.property.type !== 'Identifier' ||
            node.callee.property.name !== 'parse'
          ) {
            return false
          }
          const target = node.callee.object
          if (target.type === 'Identifier') return target.name.endsWith('Schema')
          return (
            target.type === 'MemberExpression' &&
            !target.computed &&
            target.property.type === 'Identifier' &&
            target.property.name === 'schema'
          )
        }
        // `{ … } as const`
        function isConstObject(node) {
          return (
            node?.type === 'TSAsExpression' &&
            node.expression.type === 'ObjectExpression' &&
            node.typeAnnotation.type === 'TSTypeReference' &&
            node.typeAnnotation.typeName.type === 'Identifier' &&
            node.typeAnnotation.typeName.name === 'const'
          )
        }
        return {
          CallExpression(node) {
            const callee = node.callee
            // XxxProblemSchema.parse(...) is reported even outside c.json (this also stops storing it in a variable and returning that)
            if (
              callee.type === 'MemberExpression' &&
              !callee.computed &&
              callee.object.type === 'Identifier' &&
              /ProblemSchema$/.test(callee.object.name) &&
              callee.property.type === 'Identifier' &&
              callee.property.name === 'parse'
            ) {
              context.report({
                node,
                message:
                  'Do not parse problem bodies. They are built from constants, so write them as `{ ... } as const`: the route types check them against the contract at compile time.',
              })
              return
            }
            if (
              callee.type !== 'MemberExpression' ||
              callee.computed ||
              callee.object.type !== 'Identifier' ||
              callee.object.name !== 'c' ||
              callee.property.type !== 'Identifier' ||
              callee.property.name !== 'json'
            ) {
              return
            }
            // A numeric status (the 2nd argument) of 300 or more is an error. Omitted means 200. A non-numeric status is treated as success
            const status = node.arguments[1]
            const isError =
              status?.type === 'Literal' && typeof status.value === 'number' && status.value >= 300
            const parsed = isSchemaParse(node.arguments[0])
            if (isError) {
              // XxxProblemSchema.parse was already reported above
              if (isConstObject(node.arguments[0]) || parsed) return
              context.report({
                node: node.arguments[0] ?? node,
                message:
                  'Write the problem body as an object literal with `as const`: `c.json({ type, title, status, detail, instance } as const, status)`. Then the route types check it against the contract at compile time.',
              })
              return
            }
            if (parsed) return
            context.report({
              node,
              message:
                'Validate the response body with its generated schema before returning it: `c.json(XxxSchema.parse(value), status)`. Otherwise a body that drifted from the contract (main.tsp) goes out unnoticed.',
            })
          },
        }
      },
    },

    // Why: one way for handlers to receive the request. Input is always read from c.req.valid(...), which went through
    //       the contract's validator (the route generated from main.tsp), and the variable is always named data.
    //       Reading c.req.json() / c.req.param() directly lets unvalidated values flow into the usecase.
    //   NG: const body = await c.req.json()
    //   NG: const { id } = c.req.valid('param')
    //   NG: PostUseCase.readPost({ id: c.req.valid('param').id })
    //   OK: const data = c.req.valid('param')
    //   OK: const data = { ...c.req.valid('param'), ...c.req.valid('json') }
    //       (when the input is split across two places, such as path and body, merge it into one data)
    // Values that are not request input, such as c.req.path, are allowed.
    'handler-request-valid': {
      meta: {
        docs: { description: "handlers receive input only as `const data = c.req.valid('...')`" },
      },
      create(context) {
        if (TEST_FILE.test(context.filename)) return {}
        // Methods that read request input without validation
        const RAW_READERS = new Set([
          'json',
          'param',
          'query',
          'queries',
          'parseBody',
          'formData',
          'text',
          'arrayBuffer',
          'blob',
        ])
        function isConstData(node) {
          const parent = node.parent
          // For each element of { ...c.req.valid('param'), ...c.req.valid('json') }, judge the merged object instead
          if (
            parent?.type === 'SpreadElement' &&
            parent.argument === node &&
            parent.parent?.type === 'ObjectExpression' &&
            parent.parent.properties.every((property) => property.type === 'SpreadElement')
          ) {
            return isConstData(parent.parent)
          }
          return (
            parent?.type === 'VariableDeclarator' &&
            parent.init === node &&
            parent.id.type === 'Identifier' &&
            parent.id.name === 'data' &&
            parent.parent?.type === 'VariableDeclaration' &&
            parent.parent.kind === 'const'
          )
        }
        return {
          CallExpression(node) {
            const callee = node.callee
            if (
              callee.type !== 'MemberExpression' ||
              callee.computed ||
              callee.property.type !== 'Identifier' ||
              callee.object.type !== 'MemberExpression' ||
              callee.object.computed ||
              callee.object.object.type !== 'Identifier' ||
              callee.object.object.name !== 'c' ||
              callee.object.property.type !== 'Identifier' ||
              callee.object.property.name !== 'req'
            ) {
              return
            }
            const method = callee.property.name
            if (method === 'valid') {
              if (isConstData(node)) return
              context.report({
                node,
                message:
                  "Receive the validated input in exactly one shape: `const data = c.req.valid('json' | 'form' | 'query' | 'param')` (or `const data = { ...c.req.valid('param'), ...c.req.valid('json') }` when the input comes from two places). Don't destructure it, rename it, or read it inline, so every handler reads its input the same way.",
              })
              return
            }
            if (!RAW_READERS.has(method)) return
            context.report({
              node,
              message: `\`c.req.${method}()\` reads the request before validation. Declare the input in main.tsp and read it as \`const data = c.req.valid('...')\`, so only values that passed the contract reach the usecase.`,
            })
          },
        }
      },
    },

    // Why: services touch the DB only inside the try of Effect.tryPromise.
    //       Outside it, a DB failure gets no name (DatabaseError ...) and vanishes from the type.
    //   NG: return Effect.succeed(await db.select().from(posts))
    //   OK: return Effect.tryPromise({ try: () => db.select().from(posts), catch: (cause) => new DatabaseError({ cause }) })
    'service-db-in-try': {
      meta: {
        docs: { description: 'services may touch db only inside Effect.tryPromise({ try })' },
      },
      create(context) {
        if (TEST_FILE.test(context.filename)) return {}
        const tryBodies = []
        return {
          CallExpression(node) {
            if (effectMethod(node.callee) !== 'tryPromise') return
            const options = node.arguments[0]
            if (options?.type !== 'ObjectExpression') return
            for (const property of options.properties) {
              if (
                property.type === 'Property' &&
                property.key.type === 'Identifier' &&
                property.key.name === 'try'
              ) {
                tryBodies.push(property.value)
              }
            }
          },
          MemberExpression(node) {
            if (node.object.type !== 'Identifier' || node.object.name !== 'db') return
            if (tryBodies.some((body) => within(node, body))) return
            context.report({
              node,
              message:
                'Touch `db` only inside `Effect.tryPromise({ try: () => db..., catch: (cause) => new DatabaseError({ cause }) })`, so a database failure always has a name in the Effect type.',
            })
          },
        }
      },
    },

    // Why: the UI must not call the API with fetch directly. Going through the generated SWR hooks or the shared client
    //       keeps types, cache keys and error shapes in line with the contract.
    //   NG: const res = await fetch('/api/posts')
    //   OK: const { data } = useGetPosts({ query: { rows: 20 } })
    // Enabled only for app/routes, app/islands and app/components in the config. Tests are skipped.
    'front-no-fetch': {
      meta: {
        docs: { description: 'front code must call the API through generated hooks, not fetch' },
      },
      create(context) {
        if (TEST_FILE.test(context.filename)) return {}
        return {
          CallExpression(node) {
            if (!isFetchCall(node.callee)) return
            context.report({
              node,
              message:
                'Do not call fetch from UI code. Use the generated SWR hooks (app/hooks) or the shared client (app/lib), so types, cache keys and error shapes come from the contract.',
            })
          },
        }
      },
    },

    // Why: in the backend, only services may send outgoing HTTP. A request is one touch of the outside world,
    //       so like the DB or R2 it is confined to a service, and the usecase only decides on its result.
    //   NG: usecases/linkPreview.ts: const res = await fetch(url)
    //   OK: readLinkPage in services/linkPreview.ts calls fetch; the usecase calls LinkPreviewService.readLinkPage
    'backend-fetch-in-services': {
      meta: { docs: { description: 'backend code may call fetch only inside services' } },
      create(context) {
        if (TEST_FILE.test(context.filename)) return {}
        return {
          CallExpression(node) {
            if (!isFetchCall(node.callee)) return
            context.report({
              node,
              message:
                'Only services may call fetch. An outgoing HTTP request is a side effect like a DB query: put it in a service function (one request, failures as a named error) and call that from the usecase.',
            })
          },
        }
      },
    },

    // Why: service fetch calls must not follow redirects automatically, and must always have a timeout.
    //       Following redirects automatically means a redirect to an internal address cannot be checked (SSRF).
    //       Without a signal, a slow site can tie up the Worker.
    //   NG: await fetch(url)
    //   OK: await fetch(url, { signal, redirect: 'manual', headers: { ... } })
    'service-fetch-options': {
      meta: {
        docs: { description: "service fetch calls must pass redirect: 'manual' and signal" },
      },
      create(context) {
        if (TEST_FILE.test(context.filename)) return {}
        return {
          CallExpression(node) {
            if (!isFetchCall(node.callee)) return
            const options = asObjectExpression(node.arguments[1])
            const redirect = options ? findProperty(options, 'redirect') : null
            const signal = options ? findProperty(options, 'signal') : null
            const manual = redirect?.value?.type === 'Literal' && redirect.value.value === 'manual'
            if (manual && signal) return
            context.report({
              node,
              message:
                "Pass `{ redirect: 'manual', signal }` to fetch in services: follow redirects yourself so each hop can be checked (SSRF), and always set a timeout.",
            })
          },
        }
      },
    },

    // Why: no buttons inside links. It is invalid HTML, Tab stops on it twice, and screen readers announce it twice.
    //   NG: <a href="/signup"><button type="button">Create account</button></a>
    //   OK: <a href="/signup" class="rounded-full bg-sky-500 px-4 py-2">Create account</a>
    'front-no-interactive-nesting': {
      meta: { docs: { description: 'disallow buttons inside links' } },
      create(context) {
        return {
          JSXOpeningElement(node) {
            const name = jsxName(node)
            if (name !== 'Button' && name !== 'button') return
            for (let current = node.parent?.parent; current; current = current.parent) {
              if (current.type !== 'JSXElement') continue
              const outer = jsxName(current.openingElement)
              if (outer !== 'Link' && outer !== 'a') continue
              context.report({
                node,
                message: `Do not put a <${name}> inside a <${outer}>. Nested interactive elements are invalid HTML and are announced and focused twice. Style the link itself as a button instead.`,
              })
              return
            }
          },
        }
      },
    },

    // Why: no elements shown only on hover (edit buttons ...). Touch screens have no hover, so the action
    //       goes unnoticed. Showing it on keyboard focus does not help on touch screens either.
    //   NG: class="opacity-0 group-hover:opacity-100"
    //   NG: class="opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
    //   NG: class="invisible hover:visible"
    //   OK: class="bg-gray-800/75 hover:bg-gray-700"   // always shown; hover only changes its look
    // hono/jsx takes the HTML attribute `class`; `className` is accepted too, so both are checked.
    'front-hover-only-visibility': {
      meta: { docs: { description: 'do not show elements only on hover' } },
      create(context) {
        // The text outside ${} of class="…" or class={`…`} (or className)
        function classText(value) {
          if (value?.type === 'Literal' && typeof value.value === 'string') return value.value
          if (
            value?.type === 'JSXExpressionContainer' &&
            value.expression.type === 'TemplateLiteral'
          ) {
            return value.expression.quasis.map((quasi) => quasi.value.raw).join(' ')
          }
          return null
        }
        return {
          JSXAttribute(node) {
            if (
              node.name.type !== 'JSXIdentifier' ||
              !['class', 'className'].includes(node.name.name)
            )
              return
            const text = classText(node.value)
            if (text === null) return
            const classes = text.split(/\s+/)
            const hidden = classes.includes('opacity-0') || classes.includes('invisible')
            const onHover = classes.some((name) =>
              /^(group|peer)?(\/[\w-]+)?-?hover(\/[\w-]+)?:(opacity-100|visible)$/.test(name),
            )
            if (!hidden || !onHover) return
            context.report({
              node,
              message:
                'This element is only shown on hover. Touch screens have no hover (and keyboard focus does not help there), so the action stays undiscoverable. Show it all the time and use hover only to change its look.',
            })
          },
        }
      },
    },

    // =========================================================================
    // 4. Keep domain pure (the same input always gives the same result, with no side effects)
    // =========================================================================

    // Why: domain may import only zod and other domain files (an allowlist: everything else is forbidden).
    //       A denylist leaks every time a new library (id generation, dates, HTTP clients ...) is added.
    //   NG: import { createId } from '@paralleldrive/cuid2'
    //   NG: import { Effect } from 'effect'
    //   NG: import { db } from '@/app/api/infra'
    //   NG: import { something } from '../services/posts'
    //   OK: import * as z from 'zod'
    //   OK: import { makePost } from './post'
    //   OK: import * as PostDomain from '@/app/api/domain'
    // Tests (*.test.ts) are skipped (they import the test runner).
    'domain-import-allowlist': {
      meta: {
        docs: { description: 'domain may import only zod, constants and other domain modules' },
      },
      create(context) {
        if (TEST_FILE.test(context.filename)) return {}
        // Constants are plain values, so domain may read them too.
        const allowed = [
          /^zod(\/.*)?$/,
          /^\.\/[^/]+$/,
          /^@\/app\/api\/domain(\/.*)?$/,
          /^@\/app\/api\/constants$/,
        ]
        function message(source) {
          return `Domain may import only zod, constants and other domain modules, not \`${source}\`. Domain is pure functions over plain values: anything that talks to the outside world (db, http, ids, the clock, effect) belongs in a usecase or service, which passes the resulting values in as arguments.`
        }
        function check(node) {
          const source = node.source?.value
          if (typeof source !== 'string') return
          if (allowed.some((pattern) => pattern.test(source))) return
          context.report({ node: node.source, message: message(source) })
        }
        return {
          ImportDeclaration: check,
          ExportNamedDeclaration: check,
          ExportAllDeclaration: check,
          ImportExpression(node) {
            context.report({ node, message: message('import()') })
          },
          CallExpression(node) {
            if (node.callee.type === 'Identifier' && node.callee.name === 'require') {
              context.report({ node, message: message('require()') })
            }
          },
        }
      },
    },

    // Why: keep domain pure. The current time, random numbers and UUIDs change on every call, so the same
    //       arguments give different answers (and a test cannot state the expected value). Create them in the caller and pass them in.
    //   NG: return input.exp < Date.now() / 1000
    //   NG: const id = crypto.randomUUID()
    //   NG: const createdAt = new Date()
    //   OK: return input.exp < input.now   // now is read in the usecase / service and passed in
    //   OK: new Date('2026-01-15T09:30:00.000Z')   // a Date with an argument is a fixed value, so it is allowed
    // What comes in through imports (db, createId) is stopped by domain-import-allowlist; this rule stops the globals.
    // Tests (*.test.ts) are skipped.
    'domain-no-nondeterminism': {
      meta: { docs: { description: 'domain must not read the clock or generate random values' } },
      create(context) {
        if (TEST_FILE.test(context.filename)) return {}
        const fix =
          'Domain functions must return the same answer for the same arguments. Read the clock / generate the id in the usecase (or service) and pass the value in as an argument.'
        // Global name -> banned methods
        const banned = {
          Date: ['now'],
          Math: ['random'],
          crypto: ['randomUUID', 'getRandomValues'],
          performance: ['now'],
        }
        function memberName(node) {
          if (node.type !== 'MemberExpression' || node.computed) return null
          let object = node.object
          // Also catch forms like globalThis.crypto.randomUUID()
          if (
            object.type === 'MemberExpression' &&
            !object.computed &&
            object.object.type === 'Identifier' &&
            object.object.name === 'globalThis'
          ) {
            object = object.property
          }
          if (object.type !== 'Identifier' || node.property.type !== 'Identifier') return null
          const methods = banned[object.name]
          if (!methods || !methods.includes(node.property.name)) return null
          return `${object.name}.${node.property.name}()`
        }
        return {
          CallExpression(node) {
            const name = memberName(node.callee)
            if (name) {
              context.report({ node, message: `\`${name}\` in domain. ${fix}` })
              return
            }
            // Date() returns the current time as a string
            if (node.callee.type === 'Identifier' && node.callee.name === 'Date') {
              context.report({ node, message: `\`Date()\` in domain. ${fix}` })
            }
          },
          NewExpression(node) {
            if (
              node.callee.type === 'Identifier' &&
              node.callee.name === 'Date' &&
              node.arguments.length === 0
            ) {
              context.report({ node, message: `\`new Date()\` in domain. ${fix}` })
            }
          },
        }
      },
    },

    // Why: keep domain to "take arguments, return a value". Stop anything that touches the outside world.
    //   NG: await fetch(url)                 // I/O
    //   NG: console.log(post)                // I/O (log with Effect.log in the usecase)
    //   NG: setTimeout(() => {}, 1000)       // a timer
    //   NG: async function makePost() {}     // domain is synchronous; await in the usecase
    //   OK: export function isSameUser(input) { return input.userId === input.targetId }
    // Tests (*.test.ts) are skipped.
    'domain-no-side-effects': {
      meta: { docs: { description: 'domain functions must not perform I/O or be async' } },
      create(context) {
        if (TEST_FILE.test(context.filename)) return {}
        const IO_CALLS = new Set([
          'fetch',
          'setTimeout',
          'setInterval',
          'setImmediate',
          'queueMicrotask',
          'requestAnimationFrame',
        ])
        const IO_OBJECTS = new Set([
          'console',
          'process',
          'window',
          'document',
          'navigator',
          'localStorage',
          'sessionStorage',
          'caches',
          'indexedDB',
        ])
        const IO_CONSTRUCTORS = new Set(['XMLHttpRequest', 'WebSocket', 'EventSource', 'Worker'])
        const tail =
          'Domain functions take values and return values; do this in the usecase (or service) and pass the result in.'
        function reportAsync(node) {
          if (node.async) {
            context.report({
              node,
              message: `Async function in domain. Domain is synchronous - await things in the usecase and pass the awaited values in.`,
            })
          }
        }
        return {
          CallExpression(node) {
            if (node.callee.type === 'Identifier' && IO_CALLS.has(node.callee.name)) {
              context.report({ node, message: `\`${node.callee.name}()\` in domain. ${tail}` })
            }
          },
          NewExpression(node) {
            if (node.callee.type === 'Identifier' && IO_CONSTRUCTORS.has(node.callee.name)) {
              context.report({ node, message: `\`new ${node.callee.name}()\` in domain. ${tail}` })
            }
          },
          MemberExpression(node) {
            if (node.object.type === 'Identifier' && IO_OBJECTS.has(node.object.name)) {
              context.report({ node, message: `\`${node.object.name}\` in domain. ${tail}` })
            }
          },
          FunctionDeclaration: reportAsync,
          FunctionExpression: reportAsync,
          ArrowFunctionExpression: reportAsync,
        }
      },
    },

    // Why: every pure domain function gets a test. Inputs and outputs alone verify it, so it needs no mocks and is cheap.
    //   NG: only app/api/domain/media.ts exists
    //   OK: app/api/domain/media.ts and app/api/domain/media.test.ts both exist
    // An index.ts that only re-exports is skipped.
    'domain-require-test': {
      meta: { docs: { description: 'every domain module must have a sibling .test.ts' } },
      create(context) {
        const filename = context.filename
        if (
          !DOMAIN_PATH.test(filename) ||
          TEST_FILE.test(filename) ||
          /(^|[\\/])index\.tsx?$/u.test(filename)
        ) {
          return {}
        }
        const testFile = filename.replace(/\.(tsx?)$/u, '.test.$1')
        return {
          Program(node) {
            if (existsSync(testFile)) return
            context.report({
              node,
              message: `Domain module has no test. Add \`${testFile.split(/[\\/]/u).at(-1)}\` next to it: domain functions are pure, so they can be tested with plain inputs and outputs.`,
            })
          },
        }
      },
    },

    // =========================================================================
    // 5. Do not modify values (validated or returned values are never changed afterwards)
    // =========================================================================

    // Why: no let. With reassignment, the reader has to keep tracking what the variable holds "now".
    //   NG: let total = 0; for (const item of items) total += item.price
    //   OK: const total = items.reduce((sum, item) => sum + item.price, 0)
    // Tests (*.test.ts) are skipped.
    'no-let': {
      meta: { docs: { description: 'disallow let; build values with const and new values' } },
      create(context) {
        if (TEST_FILE.test(context.filename)) return {}
        return {
          VariableDeclaration(node) {
            if (node.kind !== 'let') return
            context.report({
              node,
              message:
                'Do not use `let`. A reassigned variable makes the reader track what it holds at each line. Compute the value once with `const` (map / filter / reduce / a ternary), or return a new value instead of updating the old one.',
            })
          },
        }
      },
    },

    // Why: no in-place array mutation. Every other place holding the same array sees the change.
    //   NG: items.push(item) / items.sort(byDate) / items.splice(0, 1) / items.reverse()
    //   OK: [...items, item] / items.toSorted(byDate) / items.toSpliced(0, 1) / items.toReversed()
    // Tests (*.test.ts) are skipped.
    'no-array-mutation': {
      meta: { docs: { description: 'disallow in-place array mutation methods' } },
      create(context) {
        if (TEST_FILE.test(context.filename)) return {}
        const instead = {
          push: '[...items, item]',
          pop: 'items.slice(0, -1) / items.at(-1)',
          shift: 'items.slice(1) / items[0]',
          unshift: '[item, ...items]',
          splice: 'items.toSpliced(...)',
          sort: 'items.toSorted(...)',
          reverse: 'items.toReversed()',
          fill: 'Array.from({ length }, () => value)',
          copyWithin: 'a new array built with slice / spread',
        }
        return {
          CallExpression(node) {
            const callee = node.callee
            if (
              callee.type !== 'MemberExpression' ||
              callee.computed ||
              callee.property.type !== 'Identifier'
            )
              return
            const name = callee.property.name
            if (!Object.hasOwn(instead, name)) return
            context.report({
              node,
              message: `Do not mutate an array in place with \`.${name}()\`. Anyone holding the same array sees the change. Build a new array instead: ${instead[name]}.`,
            })
          },
        }
      },
    },

    // Why: no writing to object properties. const does not stop the contents from being modified.
    //   NG: const user = { name }; user.name = name.trim()
    //   NG: delete user.password
    //   OK: const user = { name: name.trim() }
    //   OK: const { password, ...rest } = user
    // Exception: refs (ref.current = …) and writes to the DOM behind a ref (inputRef.current.value = '') are allowed.
    //       A ref is a box meant to be written, and the DOM is manipulated imperatively. Tests are skipped.
    'no-property-assignment': {
      meta: { docs: { description: 'disallow assigning to or deleting object properties' } },
      create(context) {
        if (TEST_FILE.test(context.filename)) return {}
        const message =
          'Do not modify an object property. Build a new object instead (`{ ...value, field }`, or destructure with `const { field, ...rest } = value` to drop one). Only refs (`ref.current = …`, `inputRef.current.value = …`) are exempt.'
        function isCurrent(node) {
          return (
            node.type === 'MemberExpression' &&
            !node.computed &&
            node.property.type === 'Identifier' &&
            node.property.name === 'current'
          )
        }
        // ref.current = … and writes to the DOM behind a ref (inputRef.current.value = '') are allowed
        function isRefCurrent(node) {
          return isCurrent(node) || (node.type === 'MemberExpression' && isCurrent(node.object))
        }
        return {
          AssignmentExpression(node) {
            if (node.left.type === 'MemberExpression' && !isRefCurrent(node.left))
              context.report({ node, message })
          },
          UpdateExpression(node) {
            if (node.argument.type === 'MemberExpression' && !isRefCurrent(node.argument))
              context.report({ node, message })
          },
          UnaryExpression(node) {
            if (node.operator === 'delete') context.report({ node, message })
          },
        }
      },
    },

    // Why: make values that are not meant to change unchangeable in the type too (as const gives readonly and literal types).
    //       1) object / array literals stored in a module-level const (constant tables)
    //       2) object / array literals returned from backend domain / usecases / services (returned values must not be modified later)
    //   NG: const sizes = { sm: 'h-8', md: 'h-10' }
    //   NG: return { authors, repostCounts }                  // app/api/services/posts.ts
    //   NG: postParts.authors.map((author) => [author.id, author])   // app/api/domain/post.ts
    //   OK: const sizes = { sm: 'h-8', md: 'h-10' } as const satisfies Record<Size, string>
    //   OK: return { authors, repostCounts } as const
    // Exception: frontend return values (state updates, useMemo ...) are out of scope for 2). Tests are skipped too.
    //       Primitives such as strings and numbers already have literal types in a const, so they do not need it.
    'require-as-const': {
      meta: {
        docs: {
          description:
            'object / array literals that are not meant to change must end with as const',
        },
      },
      create(context) {
        const filename = context.filename
        if (TEST_FILE.test(filename)) return {}
        const checkReturns = /(^|[\\/])app[\\/]api[\\/](domain|usecases|services)[\\/]/.test(
          filename,
        )
        function isAsConst(node) {
          return (
            node.type === 'TSAsExpression' &&
            node.typeAnnotation.type === 'TSTypeReference' &&
            node.typeAnnotation.typeName.type === 'Identifier' &&
            node.typeAnnotation.typeName.name === 'const'
          )
        }
        // Look through `( … )` and `satisfies T` (`{ … } as const satisfies T` is OK, `{ … } satisfies T` is NG)
        function unwrap(node) {
          if (node.type === 'ParenthesizedExpression') return unwrap(node.expression)
          if (node.type === 'TSSatisfiesExpression') return unwrap(node.expression)
          return node
        }
        function check(node, where) {
          if (!node) return
          const inner = unwrap(node)
          if (isAsConst(inner)) return
          if (inner.type !== 'ObjectExpression' && inner.type !== 'ArrayExpression') return
          context.report({
            node,
            message: `Add \`as const\` to this ${inner.type === 'ObjectExpression' ? 'object' : 'array'} literal (${where}), so it is typed readonly and cannot be modified later. With \`satisfies\`, write \`{ … } as const satisfies T\`.`,
          })
        }
        return {
          VariableDeclarator(node) {
            const declaration = node.parent
            const scope = declaration.parent
            if (declaration.kind !== 'const') return
            if (
              scope.type === 'Program' ||
              (scope.type === 'ExportNamedDeclaration' && scope.parent.type === 'Program')
            )
              check(node.init, 'a module-level constant')
          },
          ReturnStatement(node) {
            if (checkReturns)
              check(node.argument, 'a value returned from domain / usecases / services')
          },
          ArrowFunctionExpression(node) {
            if (checkReturns && node.expression)
              check(node.body, 'a value returned from domain / usecases / services')
          },
        }
      },
    },

    // =========================================================================
    // 6. Do not hide failures (failures are named errors; swallowing one always logs it)
    // =========================================================================

    // Why: no throw in the backend. A thrown failure is not in the type, so callers cannot know what to handle.
    //       Return a Data.TaggedError with Effect.fail, and the handler's Match.exhaustive turns a forgotten case into a type error.
    //   NG: if (!post) throw new NotFoundError({ message: 'Post not found' })
    //   NG: throw new Error('unreachable')
    //   OK: if (!post) return yield* Effect.fail(new NotFoundError({ message: 'Post not found' }))
    //   OK: domain returns failures as values (e.g. a broken cursor is undefined); the usecase turns them into Effect.fail
    // Frontend code is out of scope: the config enables this for app/api/** only.
    // Tests (*.test.ts) are skipped too.
    'no-throw': {
      meta: { docs: { description: 'backend code must not throw; fail with Effect.fail instead' } },
      create(context) {
        if (TEST_FILE.test(context.filename)) return {}
        return {
          ThrowStatement(node) {
            context.report({
              node,
              message:
                "Do not throw in the backend. A thrown error is invisible in the type, so callers cannot know what to handle. Return `yield* Effect.fail(new XxxError(...))` (a Data.TaggedError) so it shows up in Effect<A, E> and the handler's Match.exhaustive forces it to be mapped to an HTTP status. In domain, return a value (e.g. undefined) and let the usecase turn it into an Effect failure.",
            })
          },
        }
      },
    },

    // Why: no try / catch in the backend. The caught error is unknown, and what failed vanishes from the type.
    //   NG: try { await db.insert(...) } catch (error) { ... }
    //   OK: Effect.tryPromise({ try: () => db.insert(...), catch: (cause) => new DatabaseError({ cause }) })
    // Tests (*.test.ts) are skipped. Enabled only for app/api/** in the config.
    'no-try-catch': {
      meta: {
        docs: { description: 'backend code must not use try / catch; use Effect.tryPromise' },
      },
      create(context) {
        if (TEST_FILE.test(context.filename)) return {}
        return {
          TryStatement(node) {
            context.report({
              node,
              message:
                'Do not use try / catch in the backend. The caught error is `unknown`, so the failure disappears from the type. Wrap the call in `Effect.tryPromise({ try, catch: (cause) => new XxxError({ cause }) })` so it has a name (a Data.TaggedError) in Effect<A, E>.',
            })
          },
        }
      },
    },

    // Why: order a handler's failure branches by the status code they return, lowest first (4xx -> 5xx).
    //       That matches the order of the responses in the spec (main.tsp), and reads from mild to severe failures.
    //       The order among equal codes (two 404s ...) does not matter.
    //   NG: Match.value(error).pipe(Match.tag('DatabaseError', ... 503), Match.tag('NotFoundError', ... 404), Match.exhaustive)
    //   OK: Match.value(error).pipe(Match.tag('NotFoundError', ... 404), Match.tag('DatabaseError', ... 503), Match.exhaustive)
    'match-status-order': {
      meta: {
        docs: {
          description: 'Match.tag branches must be ordered by the status code they return',
        },
      },
      create(context) {
        /** The status code of the first c.json(..., 404) found inside a branch. */
        function statusCodeOf(node) {
          if (node === null || typeof node !== 'object') return undefined
          if (
            node.type === 'CallExpression' &&
            node.callee.type === 'MemberExpression' &&
            !node.callee.computed &&
            node.callee.object.type === 'Identifier' &&
            node.callee.object.name === 'c' &&
            node.callee.property.type === 'Identifier' &&
            (node.callee.property.name === 'json' || node.callee.property.name === 'body') &&
            node.arguments[1]?.type === 'Literal' &&
            typeof node.arguments[1].value === 'number'
          ) {
            return node.arguments[1].value
          }
          for (const [key, value] of Object.entries(node)) {
            if (key === 'parent') continue
            const children = Array.isArray(value) ? value : [value]
            for (const child of children) {
              if (child !== null && typeof child === 'object' && typeof child.type === 'string') {
                const code = statusCodeOf(child)
                if (code !== undefined) return code
              }
            }
          }
          return undefined
        }
        function isMatchCall(node, name) {
          return (
            node?.type === 'CallExpression' &&
            node.callee.type === 'MemberExpression' &&
            !node.callee.computed &&
            node.callee.object.type === 'Identifier' &&
            node.callee.object.name === 'Match' &&
            node.callee.property.type === 'Identifier' &&
            node.callee.property.name === name
          )
        }
        return {
          CallExpression(node) {
            const callee = node.callee
            if (
              callee.type !== 'MemberExpression' ||
              callee.computed ||
              callee.property.type !== 'Identifier' ||
              callee.property.name !== 'pipe' ||
              !isMatchCall(callee.object, 'value')
            ) {
              return
            }
            const branches = node.arguments.flatMap((argument) => {
              if (!isMatchCall(argument, 'tag')) return []
              const tag =
                argument.arguments[0]?.type === 'Literal' ? argument.arguments[0].value : '?'
              const code = statusCodeOf(argument.arguments[1])
              return code === undefined ? [] : [{ tag, code }]
            })
            const codes = branches.map((branch) => branch.code)
            const sorted = codes.toSorted((a, b) => a - b)
            if (codes.every((code, index) => code === sorted[index])) return
            context.report({
              node,
              message: `Order the \`Match.tag\` branches by the status code they return (${branches.map((branch) => `${branch.tag} → ${branch.code}`).join(', ')}). List them as ${sorted.join(', ')}, the same order as the responses in main.tsp.`,
            })
          },
        }
      },
    },

    // Why: no "everything else" branch in failure handling. Ending with Match.exhaustive makes a new kind of failure a type error.
    //       With Match.orElse ("the rest is a 500"), new failures silently fall into it.
    //   NG: Match.value(error).pipe(Match.tag('NotFoundError', ...), Match.orElse(() => /* 500 */))
    //   NG: Match.value(error).pipe(Match.tag('NotFoundError', ...))   // no ending
    //   OK: Match.value(error).pipe(Match.tag('NotFoundError', ...), Match.tag('DatabaseError', ...), Match.exhaustive)
    'match-exhaustive': {
      meta: {
        docs: {
          description:
            'Match pipelines must end with Match.exhaustive; Match.orElse is not allowed',
        },
      },
      create(context) {
        function isMatchMember(node, name) {
          return (
            node?.type === 'MemberExpression' &&
            !node.computed &&
            node.object.type === 'Identifier' &&
            node.object.name === 'Match' &&
            node.property.type === 'Identifier' &&
            node.property.name === name
          )
        }
        return {
          MemberExpression(node) {
            if (isMatchMember(node, 'orElse')) {
              context.report({
                node,
                message:
                  'Do not use `Match.orElse`. A catch-all branch swallows every failure added later without a type error. List each `_tag` with `Match.tag` and end with `Match.exhaustive`.',
              })
            }
          },
          CallExpression(node) {
            // Only look at the Match.value(x).pipe(...) form
            const callee = node.callee
            if (
              callee.type !== 'MemberExpression' ||
              callee.computed ||
              callee.property.type !== 'Identifier' ||
              callee.property.name !== 'pipe'
            ) {
              return
            }
            const target = callee.object
            if (target.type !== 'CallExpression' || !isMatchMember(target.callee, 'value')) return
            const last = node.arguments.at(-1)
            if (isMatchMember(last, 'exhaustive')) return
            context.report({
              node,
              message:
                'End this `Match.value(...).pipe(...)` with `Match.exhaustive`, so that adding a new failure to the Effect makes this a type error instead of an unhandled case.',
            })
          },
        }
      },
    },

    // Why: do not swallow failures silently. When Effect.catch etc. drops a failure, log it or turn it into another failure.
    //       Effect.ignore drops it without a trace, so it is not used.
    //   NG: deleteBucket({ key }).pipe(Effect.catch(() => Effect.void))
    //   NG: deleteBucket({ key }).pipe(Effect.ignore)
    //   OK: deleteBucket({ key }).pipe(Effect.catch((error) => Effect.logError('r2 delete failed', error.cause)))
    //   OK: readRow().pipe(Effect.catch((error) => Effect.fail(new NotFoundError({ message: '…' }))))
    'catch-must-log': {
      meta: {
        docs: {
          description: 'recovering from a failure must log it or turn it into another failure',
        },
      },
      create(context) {
        if (TEST_FILE.test(context.filename)) return {}
        const RECOVER =
          /^(catch|catchAll|catchCause|catchAllCause|catchTag|catchTags|catchIf|catchSome|catchSomeCause|orElse|orElseSucceed|orElseFail)$/
        const open = []
        return {
          // Effect.ignore is passed as a value, as in pipe(Effect.ignore), so look at references, not calls
          MemberExpression(node) {
            const method = effectMethod(node)
            if (method === null || !/^ignore/.test(method)) return
            context.report({
              node,
              message: `Do not use \`Effect.${method}\`: it drops the failure without a trace. Use \`Effect.catch((error) => Effect.logError('...', error.cause))\` so the failure is at least logged.`,
            })
          },
          CallExpression(node) {
            const method = effectMethod(node.callee)
            if (method === null) return
            if (RECOVER.test(method)) {
              open.push({ node, method, handled: false })
              return
            }
            if (/^log/.test(method) || method === 'fail' || method === 'failSync') {
              for (const frame of open) if (within(node, frame.node)) frame.handled = true
            }
          },
          'CallExpression:exit'(node) {
            const index = open.findIndex((frame) => frame.node === node)
            if (index === -1) return
            const [frame] = open.splice(index, 1)
            if (frame.handled) return
            context.report({
              node,
              message: `\`Effect.${frame.method}\` swallows the failure. Log it (\`Effect.logError('...', error.cause)\`) or turn it into another named failure (\`Effect.fail(new XxxError(...))\`) so it never disappears silently.`,
            })
          },
        }
      },
    },

    // =========================================================================
    // 7. One shape (function arguments, classes, types)
    // =========================================================================

    // Why: one shape for usecase / service / domain functions: a single Zod Input schema argument.
    //       With one shape, people and AI can read one existing function and write the next the same way, and arguments are never swapped.
    //   NG: export function parseCursor(cursor: string)
    //   NG: export function createFollow(followerId: string, username: string)
    //   NG: export function createFollow(input: z.infer<typeof FollowInput>)   // the name does not match the function
    //   NG: export const parseCursor = (cursor: string) => …                     // arrow functions too
    //   OK: const CreateFollowInput = z.object({ ... }).readonly().meta({ ... })
    //       export function createFollow(input: z.infer<typeof CreateFollowInput>) { ... }
    // Enabled only for app/api/{usecases,services,domain}/** in the config. index.ts and tests are skipped.
    'layer-function-shape': {
      meta: {
        docs: {
          description: 'layer functions take a single readonly Zod Input named after the function',
        },
      },
      create(context) {
        const filename = context.filename
        if (TEST_FILE.test(filename) || /(^|[\\/])index\.tsx?$/.test(filename)) return {}
        const schemas = new Map()
        const functions = []
        function pascal(name) {
          return name.charAt(0).toUpperCase() + name.slice(1)
        }
        // Return Xxx of z.infer<typeof Xxx>
        function inferredSchemaName(annotation) {
          const type = annotation?.typeAnnotation
          if (type?.type !== 'TSTypeReference') return null
          const typeName = type.typeName
          const isZInfer =
            typeName?.type === 'TSQualifiedName' &&
            typeName.left.type === 'Identifier' &&
            typeName.left.name === 'z' &&
            typeName.right.name === 'infer'
          if (!isZInfer) return null
          const params = type.typeArguments?.params ?? []
          const query = params[0]
          if (query?.type !== 'TSTypeQuery' || query.exprName.type !== 'Identifier') return null
          return query.exprName.name
        }
        return {
          VariableDeclarator(node) {
            if (node.id.type === 'Identifier' && node.init) {
              schemas.set(node.id.name, chainMethodNames(node.init))
            }
          },
          ExportNamedDeclaration(node) {
            const declaration = node.declaration
            if (declaration?.type === 'FunctionDeclaration' && declaration.id) {
              functions.push({ id: declaration.id, params: declaration.params })
            }
            // export const f = (input) => … / export const f = function (input) { … }
            if (declaration?.type === 'VariableDeclaration') {
              for (const declarator of declaration.declarations) {
                const init = declarator.init
                if (
                  declarator.id.type === 'Identifier' &&
                  (init?.type === 'ArrowFunctionExpression' || init?.type === 'FunctionExpression')
                ) {
                  functions.push({ id: declarator.id, params: init.params })
                }
              }
            }
          },
          'Program:exit'() {
            for (const fn of functions) {
              const name = fn.id.name
              const expected = `${pascal(name)}Input`
              const [param, ...rest] = fn.params
              const schema =
                param?.type === 'Identifier' && param.name === 'input' && rest.length === 0
                  ? inferredSchemaName(param.typeAnnotation)
                  : null
              if (schema !== expected) {
                context.report({
                  node: fn.id,
                  message: `\`${name}\` must take exactly one argument: \`input: z.infer<typeof ${expected}>\`. Declare \`const ${expected} = z.object({ ... }).readonly().meta({ ... })\` in this file. One shape for every function means anyone (or any AI) can copy an existing one, and arguments can never be passed in the wrong order.`,
                })
                continue
              }
              const chain = schemas.get(expected)
              if (!chain) {
                context.report({
                  node: fn.id,
                  message: `Declare \`const ${expected} = z.object({ ... }).readonly().meta({ ... })\` in the same file as \`${name}\`.`,
                })
              } else if (!chain.includes('readonly')) {
                context.report({
                  node: fn.id,
                  message: `\`${expected}\` must end with \`.readonly()\` so \`${name}\` cannot modify what it is given.`,
                })
              }
            }
          },
        }
      },
    },

    // Why: no classes in the backend. Data is plain objects shaped by Zod; behaviour is functions.
    //       AI tends toward classes and DI, so the only place classes may live is the failure types (errors/).
    //   NG: services/user-repository.ts: class UserRepository { ... }
    //   NG: errors/index.ts: class NotFoundError extends Error { ... }
    //   OK: errors/index.ts: class NotFoundError extends Data.TaggedError('NotFoundError')<{ ... }> {}
    'no-class': {
      meta: {
        docs: { description: 'backend may declare classes only as Data.TaggedError in errors/' },
      },
      create(context) {
        const filename = context.filename
        if (TEST_FILE.test(filename)) return {}
        const inErrors = ERRORS_MODULE.test(filename)
        function isTaggedError(node) {
          const sup = node.superClass
          return (
            sup?.type === 'CallExpression' &&
            sup.callee.type === 'MemberExpression' &&
            sup.callee.object.type === 'Identifier' &&
            sup.callee.object.name === 'Data' &&
            sup.callee.property.type === 'Identifier' &&
            sup.callee.property.name === 'TaggedError'
          )
        }
        function check(node) {
          if (inErrors && isTaggedError(node)) return
          context.report({
            node,
            message: inErrors
              ? "Classes in errors/ must extend `Data.TaggedError('Name')` so the failure has a `_tag` that Match.tag and Match.exhaustive can see."
              : 'Do not declare classes in the backend. Shape data with a Zod schema (plain objects) and write behaviour as functions in domain / usecase / service. The only classes are failures in errors/ (Data.TaggedError).',
          })
        }
        return { ClassDeclaration: check, ClassExpression: check }
      },
    },

    // Why: leave return types to inference. An annotation means keeping two places (implementation and annotation) in sync,
    //       and drift from the type inferred from the zod input or from the Effect failure type (E) is easy to miss.
    //   NG: export function readPost(input: …): Effect.Effect<Post, NotFoundError> { … }
    //   NG: const toKey = (id: string): string => `posts/${id}`
    //   OK: export function readPost(input: …) { … }
    //   OK: function isPost(value: unknown): value is Post { … }   // type predicates cannot be inferred
    //   OK: function walk(node: Node): number { … walk(child) … }  // recursive functions cannot be inferred
    'no-return-type': {
      meta: {
        docs: {
          description:
            'leave return types to inference (type predicates and recursive functions excepted)',
        },
      },
      create(context) {
        // The function's name: the declared name, or the variable name for `const f = () => …`.
        function nameOf(node) {
          if (node.id?.type === 'Identifier') return node.id.name
          const parent = node.parent
          if (parent?.type === 'VariableDeclarator' && parent.id.type === 'Identifier')
            return parent.id.name
          return undefined
        }
        // Whether the body calls `name(...)`.
        function callsItself(node, name) {
          const stack = [node.body]
          while (stack.length > 0) {
            const current = stack.pop()
            if (current === null || typeof current !== 'object') continue
            if (Array.isArray(current)) {
              stack.push(...current)
              continue
            }
            if (
              current.type === 'CallExpression' &&
              current.callee.type === 'Identifier' &&
              current.callee.name === name
            ) {
              return true
            }
            for (const [key, value] of Object.entries(current)) {
              if (key !== 'parent' && value !== null && typeof value === 'object') stack.push(value)
            }
          }
          return false
        }
        function check(node) {
          const returnType = node.returnType
          if (!returnType) return
          if (returnType.typeAnnotation.type === 'TSTypePredicate') return
          const name = nameOf(node)
          if (name !== undefined && callsItself(node, name)) return
          context.report({
            node: returnType,
            message:
              'Do not annotate the return type; let TypeScript infer it from the implementation (and from the zod input / Effect types). Only type predicates (`x is T`) and recursive functions may keep one.',
          })
        }
        return {
          FunctionDeclaration: check,
          FunctionExpression: check,
          ArrowFunctionExpression: check,
        }
      },
    },

    // =========================================================================
    // 8. Write explanations and diagrams (TSDoc and mermaid diagrams)
    // =========================================================================

    // Why: require TSDoc on exported backend functions. People and AI read the TSDoc first when they use a function.
    //       What each layer requires:
    //         handlers / middleware : a TSDoc comment
    //         usecases / services   : @param input.xxx for each Input field, and @returns
    //         domain                : @param input.xxx for each Input field, @returns and @example (input and output; possible because it is pure)
    //   NG: export function makeCursor(input: z.infer<typeof MakeCursorInput>) { … }   // no TSDoc
    //   OK: /**
    //        * Build a pagination cursor.
    //        * @param input.sortAt - the timestamp the order is based on
    //        * @returns the cursor string
    //        * @example makeCursor({ sortAt: '…', id: '…' }) // => '…_…'
    //        */
    // index.ts (which only re-exports) and tests are skipped.
    'require-tsdoc': {
      meta: { docs: { description: 'exported backend functions must carry TSDoc' } },
      create(context) {
        const filename = context.filename
        if (TEST_FILE.test(filename)) return {}
        const layer = /(^|[\\/])api[\\/](handlers|usecases|services|domain|middleware)[\\/]/.exec(
          filename,
        )?.[2]
        if (!layer) return {}
        if (layer !== 'middleware' && /(^|[\\/])index\.tsx?$/.test(filename)) return {}
        const required = {
          handlers: [],
          middleware: [],
          usecases: ['@param input.', '@returns'],
          services: ['@param input.', '@returns'],
          domain: ['@param input.', '@returns', '@example'],
        }[layer]
        // The field names of each Input schema (a variable holding z.object({ ... }))
        const inputFields = new Map()
        const pending = []
        return {
          VariableDeclarator(node) {
            if (node.id.type !== 'Identifier' || !node.init) return
            const object = readChain(node.init).calls.find((call) => call.name === 'object')
            const shape = object?.args[0]
            if (shape?.type !== 'ObjectExpression') return
            inputFields.set(
              node.id.name,
              shape.properties
                .filter(
                  (property) => property.type === 'Property' && property.key.type === 'Identifier',
                )
                .map((property) => property.key.name),
            )
          },
          ExportNamedDeclaration(node) {
            // Whether each Input field has @param input.<field> is checked in Program:exit, once all schemas are collected
            if (
              required.includes('@param input.') &&
              node.declaration?.type === 'FunctionDeclaration'
            ) {
              const param = node.declaration.params[0]
              const type = param?.typeAnnotation?.typeAnnotation
              const params = type?.typeArguments?.params ?? []
              const schema =
                params[0]?.type === 'TSTypeQuery' ? params[0].exprName?.name : undefined
              if (schema) pending.push({ node, name: node.declaration.id.name, schema })
            }
            for (const { name, node: target } of exportedFunctions(node)) {
              const doc = leadingTsdoc(context, target)
              if (doc === null) {
                context.report({
                  node: target,
                  message: `\`${name}\` needs a TSDoc comment (/** … */) right above it saying what it does${required.length > 0 ? `, plus ${required.map((tag) => `\`${tag}\``).join(', ')} (required in ${layer})` : ''}. People and AI read the TSDoc before they read the body.`,
                })
                continue
              }
              const missing = required.filter((tag) => !doc.includes(tag))
              if (missing.length > 0) {
                context.report({
                  node: target,
                  message: `The TSDoc of \`${name}\` is missing ${missing.map((tag) => `\`${tag}\``).join(', ')}. In ${layer}, document each Input field (\`@param input.field - …\`), what it returns (\`@returns …\`)${layer === 'domain' ? ', and an input → output example (`@example`)' : ''}.`,
                })
              }
            }
          },
          'Program:exit'() {
            for (const { node, name, schema } of pending) {
              const doc = leadingTsdoc(context, node)
              const fields = inputFields.get(schema)
              if (doc === null || !fields) continue
              const undocumented = fields.filter(
                (field) => !new RegExp(`@param input\\.${field}\\b`).test(doc),
              )
              if (undocumented.length === 0) continue
              context.report({
                node,
                message: `The TSDoc of \`${name}\` does not describe ${undocumented.map((field) => `\`input.${field}\``).join(', ')}. Add one \`@param input.<field> - …\` line for every field of \`${schema}\`, so readers (and AI) know what to pass without opening the schema.`,
              })
            }
          },
        }
      },
    },

    // Why: require a mermaid sequence diagram in the TSDoc of handlers and usecases.
    //       It shows who calls what in which order for one request, and where it branches on failure.
    //   NG: /** Delete a post. */ export function deletePost(...)
    //   OK: /**
    //        * Delete a post.
    //        * ```mermaid
    //        * sequenceDiagram
    //        *   participant U as usecase
    //        *   participant S as PostService
    //        *   U->>S: readPostMeta
    //        * ```
    //        */
    // Enabled only for handlers / usecases in the config. index.ts and tests are skipped.
    'require-sequence-diagram': {
      meta: {
        docs: {
          description:
            'handlers and usecases must include a mermaid sequence diagram in their TSDoc',
        },
      },
      create(context) {
        const filename = context.filename
        if (TEST_FILE.test(filename) || /(^|[\\/])index\.tsx?$/.test(filename)) return {}
        return {
          ExportNamedDeclaration(node) {
            for (const { name, node: target } of exportedFunctions(node)) {
              const doc = leadingTsdoc(context, target) ?? ''
              if (doc.includes('```mermaid') && doc.includes('sequenceDiagram')) continue
              context.report({
                node: target,
                message: `Add a mermaid sequence diagram to the TSDoc of \`${name}\` (\`\`\`mermaid / sequenceDiagram): who calls whom, in what order, and where it branches on failure. One request is easier to review as a picture than as code.`,
              })
            }
          },
        }
      },
    },

    // Why: keep the calls written in a usecase's sequence diagram in line with the code, so that a removed call
    //       does not linger in the diagram (a stale diagram makes the reader think it is still called).
    //   NG: the diagram has `U->>S: readUserById` or `Note over U: build with makeAuthUser`, but the function never calls them
    //   OK: every function name (camelCase) at the start of a `->>` or `Note over` message appears in the function
    // Only the camelCase name at the start of a message is checked. Free-text descriptions and return arrows (`-->>`) are ignored.
    // Enabled only for usecases in the config. index.ts and tests are skipped.
    'sequence-diagram-calls': {
      meta: {
        docs: { description: 'calls written in a sequence diagram exist in the function body' },
      },
      create(context) {
        const filename = context.filename
        if (TEST_FILE.test(filename) || /(^|[\\/])index\.tsx?$/.test(filename)) return {}
        return {
          ExportNamedDeclaration(node) {
            for (const { name, node: target } of exportedFunctions(node)) {
              const doc = leadingTsdoc(context, target) ?? ''
              const body = context.sourceCode.getText(target)
              const calls = [
                ...doc.matchAll(/(?:[^-]->>\+?\w+|Note over [\w,]+): ([a-z]+[A-Z][A-Za-z0-9]*)/g),
              ].map((match) => match[1])
              for (const call of new Set(calls)) {
                if (call === name || new RegExp(`\\b${call}\\b`).test(body)) continue
                context.report({
                  node: target,
                  message: `The sequence diagram of \`${name}\` says it calls \`${call}\`, but the function body never mentions it. Update the diagram to what the code does now.`,
                })
              }
            }
          },
        }
      },
    },

    // Why: require a mermaid diagram in the TSDoc of services.
    //       A service that touches the DB writes an erDiagram (the tables, columns and keys it touches), so what it does
    //       to which table is visible before reading the SQL. A service that does not touch the DB (hashing, R2, JWT ...)
    //       may use any diagram that shows the flow (flowchart ...).
    //   NG: /** Read all posts. */ export function readPosts(...) { … db.select() … }
    //   NG: /** … ```mermaid flowchart … ``` */ export function readPosts(...) { … db.select() … }   // not an erDiagram
    //   OK: /** … ```mermaid erDiagram posts { string id PK "Post ID" } ``` */ export function readPosts(...) { … db.select() … }
    //   OK: /** … ```mermaid flowchart LR … ``` */ export function createPasswordHash(...) { … }   // does not touch the DB
    // Enabled only for services in the config. index.ts and tests are skipped.
    'require-er-diagram': {
      meta: {
        docs: {
          description:
            'services must include a mermaid diagram in their TSDoc (erDiagram when they touch db)',
        },
      },
      create(context) {
        const filename = context.filename
        if (TEST_FILE.test(filename) || /(^|[\\/])index\.tsx?$/.test(filename)) return {}
        const text = context.sourceCode.text
        return {
          ExportNamedDeclaration(node) {
            for (const { name, node: target } of exportedFunctions(node)) {
              const doc = leadingTsdoc(context, target) ?? ''
              const touchesDb = /\bdb\s*\./.test(text.slice(target.range[0], target.range[1]))
              if (!doc.includes('```mermaid')) {
                context.report({
                  node: target,
                  message: touchesDb
                    ? `Add a mermaid ER diagram to the TSDoc of \`${name}\` (\`\`\`mermaid / erDiagram): the tables it touches, with their columns and keys. A reader should see what the query works on before reading the SQL.`
                    : `Add a mermaid diagram to the TSDoc of \`${name}\` (\`\`\`mermaid, e.g. flowchart): what goes in, what happens, what comes out.`,
                })
                continue
              }
              if (touchesDb && !doc.includes('erDiagram')) {
                context.report({
                  node: target,
                  message: `\`${name}\` touches \`db\`, so its mermaid diagram must be an \`erDiagram\`: the tables it touches, with their columns and keys.`,
                })
              }
            }
          },
        }
      },
    },

    // =========================================================================
    // 9. Consistent test shape
    // =========================================================================

    // Why: E2E tests and hooks go inside test.describe. The result list then shows what each test protects,
    //       and describe scopes the hooks. Unit tests (Vitest) are checked by vitest/require-top-level-describe,
    //       but that rule does not know Playwright's test.describe, so E2E is checked here.
    //   NG: test('a broken body returns 422', async ({ request }) => { … })  // at the top level of the file
    //   OK: test.describe('input validation', () => { test('a broken body returns 422', async ({ request }) => { … }) })
    // File-wide settings such as test.use(...) may stay at the top level.
    'e2e-test-in-describe': {
      meta: { docs: { description: 'Playwright tests and hooks live inside test.describe' } },
      create(context) {
        return {
          Program(node) {
            for (const statement of node.body) {
              if (statement.type !== 'ExpressionStatement') continue
              const member = playwrightTestMember(statement.expression)
              if (member === undefined || !PLAYWRIGHT_TEST_MEMBERS.has(member)) continue
              context.report({
                node: statement,
                message: `Wrap \`${member === null ? 'test' : `test.${member}`}(...)\` in \`test.describe('<what it protects>', () => { ... })\`. Tests and hooks must not sit at the top level of a spec file.`,
              })
            }
          },
        }
      },
    },
  },
}

// Layer barrels and how their aliases are named (layer-namespace-alias).
const LAYER_BARRELS = [
  { specifier: '@/app/api/services', dir: 'services', suffix: 'Service' },
  { specifier: '@/app/api/usecases', dir: 'usecases', suffix: 'UseCase' },
  { specifier: '@/app/api/domain', dir: 'domain', suffix: 'Domain' },
]

// The names of the functions and constants a module exports (each file is read once).
const moduleExportsCache = new Map()
function moduleExports(file) {
  const cached = moduleExportsCache.get(file)
  if (cached) return cached
  const text = readFileSync(file, 'utf8')
  const names = new Set(
    Array.from(
      text.matchAll(/export\s+(?:async\s+)?(?:function\*?|const|let)\s+(\w+)/g),
      (match) => match[1],
    ),
  )
  moduleExportsCache.set(file, names)
  return names
}

// For a Playwright call that starts from `test`, the member name right after `test`.
//   test('…', …)                 -> null
//   test.describe('…', …)        -> 'describe'
//   test.describe.serial('…', …) -> 'describe'
//   test.beforeEach(…)           -> 'beforeEach'
// undefined for expressions that do not start from `test`.
function playwrightTestMember(expression) {
  let current = expression
  let member = null
  while (current.type === 'CallExpression' || current.type === 'MemberExpression') {
    if (current.type === 'CallExpression') {
      current = current.callee
    } else {
      member = current.property.type === 'Identifier' ? current.property.name : null
      current = current.object
    }
  }
  return current.type === 'Identifier' && current.name === 'test' ? member : undefined
}

// Playwright members that must not sit outside test.describe (the tests themselves and hooks).
// File-wide settings such as test.use / test.setTimeout are out of scope.
const PLAYWRIGHT_TEST_MEMBERS = new Set([
  null,
  'only',
  'skip',
  'fixme',
  'fail',
  'beforeEach',
  'afterEach',
  'beforeAll',
  'afterAll',
])

// The name of a JSX element ('Link' for <Link>, 'a' for <a>). null for <Foo.Bar> etc.
function jsxName(openingElement) {
  return openingElement.name.type === 'JSXIdentifier' ? openingElement.name.name : null
}

// Whether this is a call to `fetch(...)` / `window.fetch(...)` / `globalThis.fetch(...)`.
function isFetchCall(callee) {
  if (callee.type === 'Identifier') return callee.name === 'fetch'
  return (
    callee.type === 'MemberExpression' &&
    !callee.computed &&
    callee.object.type === 'Identifier' &&
    (callee.object.name === 'window' || callee.object.name === 'globalThis') &&
    callee.property.type === 'Identifier' &&
    callee.property.name === 'fetch'
  )
}

export default plugin
