// lint (oxlint) and fmt (oxfmt) settings. lint/ itself is not linted (pass it in `lintIgnore` from vite.config.ts).
//
// Usage (vite.config.ts):
//
//   import { defineConfig } from 'vite-plus'
//   import { preset } from './lint/preset'
//
//   export default defineConfig({
//     ...preset({ tailwind: true, lintIgnore: ['lint/**'] }),
//     plugins: [honox(), tailwindcss(), cloudflare()],
//     resolve: { tsconfigPaths: true },
//   })
//
// Assumed layout (the `@/*` alias points at the app root, so imports read `@/app/...`):
//   backend : app/api/* (handlers -> usecases -> services -> infra; domain is used by usecases only)
//   frontend: app/routes (HonoX file routes, rendered on the server with hono/jsx),
//             app/islands (client components, hydrated; they call the API through the generated
//             SWR hooks in app/hooks), app/components (pure server components),
//             app/utils (plain frontend functions, no markup)

import type { OxfmtConfig } from 'vite-plus/fmt'
import type { OxlintConfig, OxlintOverride } from 'vite-plus/lint'

// ---------------------------------------------------------------------------
// Building blocks for import restrictions
// ---------------------------------------------------------------------------

// Block both `foo` and `foo/bar`: two globs per directory name.
function dirGlobs(...names: string[]) {
  return names.flatMap((name) => [`**/${name}`, `**/${name}/**`])
}

// Block both `zod` and `zod/v4`: two globs per package name.
function pkgGlobs(...names: string[]) {
  return names.flatMap((name) => [name, `${name}/**`])
}

// One entry of the `paths` of no-restricted-imports.
type RestrictedPath = {
  name: string
  importNames?: string[]
  message?: string
  allowTypeImports?: boolean
}

// The RPC client (hc) is constructed in exactly one place: app/lib/client.ts (generated).
// Types (InferResponseType) and DetailedError may still be imported.
const restrictedHonoClient: RestrictedPath = {
  name: 'hono/client',
  importNames: ['hc'],
  message: 'Construct the shared client in one place; only `hc` is restricted here.',
  allowTypeImports: true,
}

// No useEffect (nor useLayoutEffect / useInsertionEffect, which are used the same way). hono/jsx
// exports them from both `hono/jsx` and `hono/jsx/dom`. Do the work in an event handler or a ref
// callback, and fetch data with the generated SWR hooks.
const effectMessage =
  'Do not use effects. Run the work in an event handler or a ref callback, fetch data with the generated SWR hooks, and reset state with `key`.'
const restrictedEffects: RestrictedPath[] = ['hono/jsx', 'hono/jsx/dom'].map((name) => ({
  name,
  importNames: ['useEffect', 'useLayoutEffect', 'useInsertionEffect'],
  message: effectMessage,
}))

// paths applied to every file.
// An override that sets no-restricted-imports replaces the earlier setting wholesale, so every override includes these.
const commonRestrictedPaths = [restrictedHonoClient, ...restrictedEffects]

// No `../` imports: they break whenever a file moves. Cross folders with the `@/` alias
// (same-folder `./` is fine). patterns are replaced wholesale by overrides too, so every override includes this.
const parentRelativeImport = {
  group: ['../*', '../**'],
  message:
    'Import across folders with the `@/` alias, not `../`. Only same-folder `./` imports are relative.',
}

// no-restricted-imports with only the common paths and patterns.
const onlyHonoClientBan: NonNullable<OxlintOverride['rules']> = {
  'no-restricted-imports': [
    'error',
    { paths: commonRestrictedPaths, patterns: [parentRelativeImport] },
  ],
}

// Build an override that forbids importing `group` from `files`.
//
// Note: an override that sets the same rule does not merge with the earlier setting; it replaces it.
// So the common paths (the hc and effect bans) are included every time.
// Also, allowTypeImports has no effect in patterns, so type imports are forbidden too.
function importBoundary(
  files: string[],
  group: string[],
  message: string,
  extraPaths: RestrictedPath[] = [],
  extraPatterns: { group: string[]; message: string }[] = [],
) {
  return {
    files,
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [...commonRestrictedPaths, ...extraPaths],
          patterns: [{ group, message }, ...extraPatterns, parentRelativeImport],
        },
      ],
    },
    // Let the type be inferred, and check it against OxlintOverride so 'error' does not widen to string
  } satisfies OxlintOverride
}

// ---------------------------------------------------------------------------
// Base lint settings
// ---------------------------------------------------------------------------

// Only the plugins listed here are enabled (the 4 defaults, eslint through oxc, must be listed too).
const plugins: NonNullable<OxlintConfig['plugins']> = [
  'eslint',
  'typescript',
  'unicorn',
  'oxc',
  'import',
  'promise',
  'react',
  'jsx-a11y',
  'vitest',
]

// Only these 3 categories are enabled wholesale.
// style / restriction contain rules that contradict each other, so only the needed ones are enabled individually.
const categories: NonNullable<OxlintConfig['categories']> = {
  correctness: 'error',
  suspicious: 'error',
  perf: 'error',
}

// Each rule's comment has this form:
//   Why: what the rule prevents
//   NG:  code that is reported
//   OK:  the correct way to write it
const rules: NonNullable<OxlintConfig['rules']> = {
  // =========================================================================
  // Disabled rules (they do not fit how this codebase is written)
  // Turned off to allow what the OK lines show.
  // =========================================================================

  // Why: forces importing React for the old JSX transform. Not needed with the automatic runtime (hono/jsx).
  // OK:   import { useState } from 'hono/jsx'  // no React import needed
  'react/react-in-jsx-scope': 'off',

  // Why: forbids shadowing an outer name. Disabled because Effect's Match.tag reuses the name error.
  // OK:   onFailure: (error) => Match.value(error).pipe(Match.tag('NotFoundError', (error) => ...))
  'no-shadow': 'off',

  // Why: forbids names starting with `_`. Disabled because Effect errors are discriminated by `_tag`.
  // OK:   if (error._tag === 'NotFoundError') { ... }
  'no-underscore-dangle': 'off',

  // Why: forces a type argument on vi.fn. Passing the implementation already fixes the type.
  // OK:   const fetchUser = vi.fn(async () => user)
  'vitest/require-mock-type-parameters': 'off',

  // Why: prefers HTML tags over role attributes. Disabled because inline SVG cannot be an <img>.
  // OK:   <svg role="img" aria-label="Logo">...</svg>
  'jsx-a11y/prefer-tag-over-role': 'off',

  // Why: forbids spreads inside map. Disabled because that is how fields are added.
  // OK:   posts.map((post) => ({ ...post, isMine: post.authorId === viewerId }))
  'oxc/no-map-spread': 'off',

  // Why: forbids await inside loops. Disabled because things like seeding must run in order.
  // OK:   for (const user of users) { await db.insert(users).values(user) }
  'no-await-in-loop': 'off',

  // Why: forbids imports that bind nothing. Disabled because CSS and the like are loaded that way.
  // OK:   import './style.css'
  'import/no-unassigned-import': 'off',

  // Why: forbids naming a default import after a named export. Disabled because it misfires on
  //       libraries whose default and named exports share a name.
  // OK:   import toast from 'toast-lib'  // `toast` is also a named export
  //       toast.success('Saved')
  'import/no-named-as-default': 'off',
  'import/no-named-as-default-member': 'off',

  // Why: requires functions to always or never return a value. Disabled because it does not fit Hono middleware.
  // OK:   if (!token) return c.json(problem, 401)
  //       await next()  // returns nothing at the end
  'typescript/consistent-return': 'off',

  // Why: checks JSX attributes against React's DOM property names (className / htmlFor / charSet ...).
  //       Disabled because hono/jsx takes HTML attribute names as written, so it would flag correct code.
  // OK:   <label class="label" for="email"> / <meta charset="utf-8" />
  'react/no-unknown-property': 'off',

  // =========================================================================
  // Enabled rules: prevent bugs
  // =========================================================================

  // Why: no var, whose function scope hoists.
  // NG:   var count = 0
  // OK:   const count = 0
  'no-var': 'error',

  // Why: a variable that is never reassigned is const, which says the value does not change.
  // NG:   let name = 'taro'  // never reassigned
  // OK:   const name = 'taro'
  'prefer-const': 'error',

  // Why: prevent comparison mistakes caused by the implicit coercion of ==.
  // NG:   if (count == '0')
  // OK:   if (count === 0)
  eqeqeq: 'error',

  // Why: do not leave debug console.log behind. Log with Effect.log.
  // NG:   console.log(user)
  // OK:   Effect.logError('database error', error.cause)
  'no-console': 'error',

  // Why: do not omit the radix of parseInt and get '08' and the like parsed differently.
  // NG:   parseInt(page)
  // OK:   parseInt(page, 10)
  radix: 'error',

  // Why: do not forget return in map / filter callbacks.
  // NG:   users.map((user) => { user.name })
  // OK:   users.map((user) => user.name)
  'array-callback-return': 'error',

  // Why: do not switch off type checking with any. When types do not fit, verify with zod or similar.
  // NG:   const body: any = await c.req.json()
  // OK:   const body = BodySchema.parse(await c.req.json())
  'typescript/no-explicit-any': 'error',

  // Why: do not hide a possible null with `!`. It causes crashes at runtime.
  // NG:   const name = user!.name
  // OK:   if (!user) return ...
  //       const name = user.name
  'typescript/no-non-null-assertion': 'error',

  // Why: do not silence type errors with comments such as ts-ignore.
  // NG:   a ts-ignore / ts-expect-error comment above the line with the type error
  // OK:   fix the type error itself
  'typescript/ban-ts-comment': 'error',

  // Why: ESM only; no require.
  // NG:   const fs = require('node:fs')
  // OK:   import fs from 'node:fs'
  'typescript/no-require-imports': 'error',

  // Why: do not use deprecated (@deprecated) APIs; replace them early.
  // NG:   calling a function documented as deprecated
  // OK:   calling the replacement the docs point to
  'typescript/no-deprecated': 'error',

  // Why: do not pass a Promise-returning function where the result is not awaited (errors are swallowed).
  // NG:   <form onSubmit={async () => { await save() }}>
  // OK:   <form onSubmit={() => { void save() }}>
  'typescript/no-misused-promises': 'error',

  // Why: find missing cases in switches over unions.
  // NG:   switch (feed) { case 'all': ...; case 'following': ... }  // 'bookmarks' is missing
  // OK:   switch (feed) { case 'all': ...; case 'following': ...; case 'bookmarks': ... }
  'typescript/switch-exhaustiveness-check': 'error',

  // Why: imports used only as types are `import type`, so backend code does not leak into the client bundle.
  // NG:   import { AuthUser } from '@/app/api/routes'  // only used as a type
  // OK:   import type { AuthUser } from '@/app/api/routes'
  'typescript/consistent-type-imports': 'error',

  // Why: prevent `||` from treating 0 as "no value".
  //       Strings and booleans may keep `||` (an empty-string default, a logical or).
  // NG:   const rows = query.rows || 20  // 20 even when rows is 0
  // OK:   const rows = query.rows ?? 20
  // OK:   const title = link.title || link.url  // a string, so `||` is fine
  'typescript/prefer-nullish-coalescing': [
    'error',
    { ignorePrimitives: { string: true, boolean: true } },
  ],

  // Why: prevent accidentally joining strings and numbers with +.
  // NG:   'Count: ' + count
  // OK:   `Count: ${count}`
  'typescript/restrict-plus-operands': [
    'error',
    { allowNumberAndString: false, allowBoolean: false, allowNullish: false },
  ],

  // Why: do not disable lint wholesale without naming the rule.
  // NG:   an eslint-disable comment without rule names at the top of a file
  // OK:   name the rule to disable (e.g. eslint-disable-next-line no-console)
  'unicorn/no-abusive-eslint-disable': 'error',

  // Why: use the functions on Number instead of the coercing globals.
  // NG:   isNaN(value)
  // OK:   Number.isNaN(value)
  'unicorn/prefer-number-properties': 'error',

  // Why: import Node built-ins with `node:` (Workers can only resolve that form).
  // NG:   import { Buffer } from 'buffer'
  // OK:   import { Buffer } from 'node:buffer'
  'unicorn/prefer-node-protocol': 'error',

  // Why: prevent circular imports (depending on load order, a value becomes undefined).
  // NG:   a.ts imports b.ts and b.ts imports a.ts
  // OK:   extract the shared part into c.ts and import it from both
  'import/no-cycle': 'error',

  // Why: do not call hooks (useState from hono/jsx etc.) inside conditions or loops.
  // NG:   if (isOpen) { const [value, setValue] = useState('') }
  // OK:   const [value, setValue] = useState('')  // call it at the top of the component
  'react/rules-of-hooks': 'error',

  // Why: do not silence the hooks rules with disable comments.
  // NG:   // eslint-disable-next-line react/rules-of-hooks
  // OK:   rewrite the component so the hooks are called at its top
  'react/rule-suppression': 'error',

  // Why: do not write `'` or `>` raw in JSX, which leads to unclosed tags or unintended output.
  // NG:   <p>don't > this</p>
  // OK:   <p>{"don't > this"}</p>
  'react/no-unescaped-entities': 'error',

  // Why: write Fragments in the short form (<>…</>); <Fragment key> only when a key is needed.
  // NG:   <Fragment><A /><B /></Fragment>
  // OK:   <><A /><B /></>
  'react/jsx-fragments': 'error',

  // Why: write named components as function declarations (one style).
  // NG:   const Post = () => <div />
  // OK:   function Post() { return <div /> }
  'react/function-component-definition': 'error',

  // Why: forbid link text that does not say where it goes on its own, such as "click here".
  // NG:   <a href="/terms">here</a>
  // OK:   <a href="/terms">Terms of use</a>
  // The defaults plus a few more vague phrases.
  'jsx-a11y/anchor-ambiguous-text': [
    'error',
    {
      words: [
        'click here',
        'here',
        'link',
        'a link',
        'learn more',
        'read more',
        'see more',
        'more',
      ],
    },
  ],

  // Why: stop a button without a type from submitting its form.
  // NG:   <button onClick={close}>Close</button>
  // OK:   <button type="button" onClick={close}>Close</button>
  'react/button-has-type': 'error',

  // Why: stop a page opened in a new tab from controlling the original page.
  // NG:   <a href={url} target="_blank">
  // OK:   <a href={url} target="_blank" rel="noopener noreferrer">
  'react/jsx-no-target-blank': 'error',

  // Why: catch self-comparisons (always true / false) as mistakes.
  // NG:   if (value === value)
  // OK:   if (Number.isNaN(value))
  'no-self-compare': 'error',

  // Why: stop a case without break / return from running into the next case.
  // NG:   case 'like': notify(); case 'follow': follow()
  // OK:   case 'like': return notify()
  //       case 'follow': return follow()
  'no-fallthrough': 'error',

  // Why: put default last in a switch, so it reads as "none of the cases matched".
  // NG:   switch (type) { default: ...; case 'like': ... }
  // OK:   switch (type) { case 'like': ...; default: ... }
  'default-case-last': 'error',

  // Why: parameters with defaults go last (in the middle, they can only be skipped by passing undefined).
  // NG:   function paginate(rows = 20, cursor: string) {}
  // OK:   function paginate(cursor: string, rows = 20) {}
  'default-param-last': 'error',

  // Why: do not reject a Promise with a non-Error (no stack trace).
  // NG:   Promise.reject('failed')
  // OK:   Promise.reject(new Error('failed'))
  'typescript/prefer-promise-reject-errors': 'error',

  // Why: receive the .catch callback argument as unknown, not any, and check it before use.
  // NG:   promise.catch((error) => showError(error.message))
  // OK:   promise.catch((error: unknown) => showError(error instanceof Error ? error.message : 'Failed'))
  'typescript/use-unknown-in-catch-callback-variable': 'error',

  // Why: no Function type, which knows neither its parameters nor its return value.
  // NG:   const handlers: Record<string, Function> = {}
  // OK:   const handlers: Record<string, (event: Event) => void> = {}
  'typescript/no-unsafe-function-type': 'error',

  // Why: no `{}` type (it accepts anything but null and undefined).
  // NG:   type Props = {}
  // OK:   type Props = Record<string, never>  // when it takes nothing
  'typescript/no-empty-object-type': 'error',

  // Why: do not return an un-awaited Promise inside try, where catch cannot see its failure.
  // NG:   try { return fetchUser() } catch { ... }
  // OK:   try { return await fetchUser() } catch { ... }
  'typescript/return-await': 'error',

  // Why: do not throw non-Errors (no stack trace).
  // NG:   throw 'not found'
  // OK:   throw new Error('not found')
  'no-throw-literal': 'error',

  // Why: create Errors with new, to make clear that an Error is created.
  // NG:   throw Error('not found')
  // OK:   throw new Error('not found')
  'unicorn/throw-new-error': 'error',

  // Why: name the new Promise parameters resolve / reject, so they are not mixed up.
  // NG:   new Promise((ok, ng) => ...)
  // OK:   new Promise((resolve, reject) => ...)
  'promise/param-names': 'error',

  // Why: do not embed HTML strings as is (a cause of XSS).
  // NG:   <div dangerouslySetInnerHTML={{ __html: post.text }} />
  // OK:   <div>{post.text}</div>
  'react/no-danger': 'error',

  // Why: do not reassign an exported value later (the importer's value would change behind its back).
  // NG:   export let currentUser = null
  // OK:   export const currentUser = null
  'import/no-mutable-exports': 'error',

  // Why: do not test for arrays with instanceof (false for arrays created in another realm).
  // NG:   if (value instanceof Array)
  // OK:   if (Array.isArray(value))
  'unicorn/no-instanceof-array': 'error',

  // Why: do not spread any. Stop at the point an any value is assigned, member-accessed, returned, passed or called.
  //       no-explicit-any only sees places where `any` is written, so any coming from library types is stopped here.
  // NG:   const message = error.message  // error is any
  // NG:   return JSON.parse(text).id  // JSON.parse returns any
  // OK:   const message = error instanceof Error ? error.message : String(error)
  'typescript/no-unsafe-assignment': 'error',
  'typescript/no-unsafe-member-access': 'error',
  'typescript/no-unsafe-return': 'error',
  'typescript/no-unsafe-argument': 'error',
  'typescript/no-unsafe-call': 'error',

  // Why: no non-boolean conditions. Whoever writes the condition decides how null / undefined / '' are handled.
  //       `if (bio)` is false both when bio is undefined and when it is '', and which one was meant cannot be read.
  // NG:   if (user.bio) { ... }  // bio: string | null
  // OK:   if (user.bio !== null && user.bio !== '') { ... }
  //       Objects too (allowNullableObject: false): say whether "absent" is null or undefined.
  // NG:   if (!user) { ... }     // user: User | undefined
  // OK:   if (user === undefined) { ... }
  'typescript/strict-boolean-expressions': ['error', { allowNullableObject: false }],

  // Why: do not use a void (no return value) expression as a value. It looks like it returns something, but it is undefined.
  // NG:   onClick={() => setOpen(false)}  // setOpen returns void
  // OK:   onClick={() => { setOpen(false) }}
  'typescript/no-confusing-void-expression': 'error',

  // Why: do not return a value where void is expected (event handlers ...). The value is discarded and the intent is unclear.
  // NG:   onSuccess: () => mutate()  // returns a Promise
  // OK:   onSuccess: () => { void mutate() }
  'typescript/strict-void-return': 'error',

  // Why: add the u flag to regexes, so surrogate pairs (emoji ...) count as one character.
  // NG:   /^.{1,15}$/
  // OK:   /^.{1,15}$/u
  'require-unicode-regexp': 'error',

  // Why: name and stop the escape hatches.
  // NG:   z.any() / z.unknown()  // a schema that accepts anything; validation disappears (same reason as TypeSpec's no-unknown-type)
  // NG:   sql.raw(`... ${input}`)  // bypasses drizzle's placeholders; an entry point for SQL injection
  // NG:   await page.waitForTimeout(1000)  // a fixed wait is slow and still flaky now and then
  // OK:   z.object({ ... }) / sql`... ${input}` / await expect(locator).toBeVisible()
  'no-restricted-properties': [
    'error',
    {
      object: 'z',
      property: 'any',
      message:
        'z.any() validates nothing. Describe the shape (TypeSpec forbids unknown for the same reason).',
    },
    {
      object: 'z',
      property: 'unknown',
      message:
        'z.unknown() validates nothing. Describe the shape (TypeSpec forbids unknown for the same reason).',
    },
    {
      object: 'sql',
      property: 'raw',
      message:
        'sql.raw() skips placeholders and opens the door to SQL injection. Use the sql`...` template.',
    },
    {
      object: 'page',
      property: 'waitForTimeout',
      message:
        'A fixed sleep is slow and still flaky. Wait for a condition with expect(...) instead.',
    },
  ],

  // Why: no useEffect. Work that runs on every render causes missed dependencies and double runs.
  //       Set here too, so it also applies to files without an override (app/client.ts etc.).
  // NG:   useEffect(() => { setDraft(user.bio) }, [user.bio])
  // OK:   <EditForm key={user.id} /> (reset state with key) / do the work in onClick or a ref callback
  'no-restricted-imports': [
    'error',
    { paths: commonRestrictedPaths, patterns: [parentRelativeImport] },
  ],

  // =========================================================================
  // Enabled rules: complexity limits (set to fit the code; split the function when one is exceeded)
  // =========================================================================

  // Why: at most 15 branches (if / ternary / && / || / case ...) per function.
  // NG:   a function with 16 or more ifs and ternaries
  // OK:   split decisions into domain functions or named consts
  complexity: ['error', { max: 15 }],

  // Why: at most 3 levels of block nesting. Flatten with early returns when deeper.
  // NG:   if (a) { for (...) { if (b) { if (c) { ... } } } }
  // OK:   if (!a) return ...
  //       for (...) { if (b && c) { ... } }
  'max-depth': ['error', { max: 3 }],

  // Why: at most 3 levels of nested callbacks.
  // NG:   a(() => b(() => c(() => d(() => ...))))
  // OK:   name the inner callback and move it out
  'max-nested-callbacks': ['error', { max: 3 }],

  // =========================================================================
  // Enabled rules: readability (the code already follows these; keep it from slipping)
  // =========================================================================

  // Why: no else after return; keeps nesting shallow.
  // NG:   if (!post) { return notFound() } else { return ok(post) }
  // OK:   if (!post) { return notFound() }
  //       return ok(post)
  'no-else-return': 'error',

  // Why: an else holding only an if becomes else if.
  // NG:   } else { if (isFollowing) { ... } }
  // OK:   } else if (isFollowing) { ... }
  'no-lonely-if': 'error',

  // Why: no bare return at the end of a function.
  // NG:   function close() { setOpen(false); return }
  // OK:   function close() { setOpen(false) }
  'no-useless-return': 'error',

  // Why: use shorthand for properties whose name and value are the same.
  // NG:   { userId: userId, rows: rows }
  // OK:   { userId, rows }
  'object-shorthand': 'error',

  // Why: build strings with template literals.
  // NG:   '/users/' + username
  // OK:   `/users/${username}`
  'prefer-template': 'error',

  // Why: do not wrap non-computed property names in [].
  // NG:   { ['name']: name }
  // OK:   { name }
  'no-useless-computed-key': 'error',

  // Why: indexOf comparisons that includes can express become includes.
  // NG:   if (tags.indexOf(tag) !== -1)
  // OK:   if (tags.includes(tag))
  'typescript/prefer-includes': 'error',

  // Why: use find, not filter(...)[0], when only one item is wanted.
  // NG:   const post = posts.filter((post) => post.id === id)[0]
  // OK:   const post = posts.find((post) => post.id === id)
  'typescript/prefer-find': 'error',

  // Why: compare prefixes / suffixes with startsWith / endsWith.
  // NG:   if (url.indexOf('https://') === 0)
  // OK:   if (url.startsWith('https://'))
  'typescript/prefer-string-starts-ends-with': 'error',

  // Why: take the last element with at(-1).
  // NG:   const last = posts[posts.length - 1]
  // OK:   const last = posts.at(-1)
  'unicorn/prefer-at': 'error',

  // Why: use replaceAll to replace every occurrence (no forgotten /g).
  // NG:   text.replace(/\n/g, ' ')
  // OK:   text.replaceAll('\n', ' ')
  'unicorn/prefer-string-replace-all': 'error',

  // Why: take substrings with slice (substr is deprecated; substring treats negative numbers differently).
  // NG:   name.substring(0, 10)
  // OK:   name.slice(0, 10)
  'unicorn/prefer-string-slice': 'error',

  // Why: get the current time in milliseconds with Date.now().
  // NG:   new Date().getTime()
  // OK:   Date.now()
  'unicorn/prefer-date-now': 'error',

  // Why: elements without children are self-closing.
  // NG:   <Spinner></Spinner>
  // OK:   <Spinner />
  'react/self-closing-comp': 'error',

  // Why: no Fragment around a single element.
  // NG:   <><Post post={post} /></>
  // OK:   <Post post={post} />
  'react/jsx-no-useless-fragment': 'error',

  // Why: omit the value of boolean attributes that are just true.
  // NG:   <Input disabled={true} />
  // OK:   <Input disabled />
  'react/jsx-boolean-value': 'error',

  // Why: do not wrap plain-string attributes / children in {}.
  // NG:   <Button variant={'ghost'}>{'Save'}</Button>
  // OK:   <Button variant="ghost">Save</Button>
  'react/jsx-curly-brace-presence': 'error',

  // Why: name useState destructuring [value, setValue].
  // NG:   const [open, toggle] = useState(false)
  // OK:   const [open, setOpen] = useState(false)
  'react/hook-use-state': 'error',

  // =========================================================================
  // Enabled rules: tests
  // =========================================================================

  // Why: no two tests with the same name (when one fails you cannot tell which).
  // NG:   two it('creates', ...)
  // OK:   it('creates', ...) / it('does not create with an empty body', ...)
  'vitest/no-identical-title': 'error',

  // Why: do not write beforeEach etc. twice in the same describe.
  // NG:   beforeEach(a); beforeEach(b)
  // OK:   beforeEach(() => { a(); b() })
  'vitest/no-duplicate-hooks': 'error',

  // Why: beforeEach etc. come before the tests (at the top of the describe).
  // NG:   it(...); beforeEach(...)
  // OK:   beforeEach(...); it(...)
  'vitest/prefer-hooks-on-top': 'error',

  // Why: no if / switch in tests. One test per input (it.each is fine).
  // NG:   it('…', () => { if (result.ok) expect(…) })
  // OK:   it.each(cases)('$name', ({ input, expected }) => { expect(f(input)).toBe(expected) })
  'vitest/no-conditional-in-test': 'error',

  // Why: compare primitives with toBe and lengths with toHaveLength (clearer failure output).
  // NG:   expect(count).toEqual(1) / expect(posts.length).toBe(2)
  // OK:   expect(count).toBe(1) / expect(posts).toHaveLength(2)
  'vitest/prefer-to-be': 'error',
  'vitest/prefer-to-have-length': 'error',

  // Why: use matchers that say what they mean for array members, substrings and comparisons (clearer failure output).
  // NG:   expect(ids.includes(id)).toBe(true) / expect(count > 0).toBe(true) / expect(a === b).toBe(true)
  // OK:   expect(ids).toContain(id) / expect(count).toBeGreaterThan(0) / expect(a).toBe(b)
  'vitest/prefer-to-contain': 'error',
  'vitest/prefer-comparison-matcher': 'error',
  'vitest/prefer-equality-matcher': 'error',

  // Why: no return in tests (the expects after it never run).
  // NG:   test('…', () => { if (skip) return; expect(…) })
  // OK:   test.skipIf(skip)('…', () => { expect(…) })
  'vitest/no-test-return-statement': 'error',

  // Why: keep describe nesting shallow, so test names do not turn into long sentences.
  // NG:   describe('a', () => { describe('b', () => { describe('c', () => { … }) }) })  // up to 5 levels by default
  // OK:   describe('a b c', () => { … })
  'vitest/max-nested-describe': 'error',

  // Why: write test functions as test (do not mix in it). Use test inside describe too
  //       (by default it is it inside describe, so withinDescribe is set to test as well).
  // NG:   it('creates', …)
  // OK:   test('creates', …)
  'vitest/consistent-test-it': ['error', { fn: 'test', withinDescribe: 'test' }],

  // Why: tests go inside describe. They are grouped by subject (function name ...), and the result list shows what each one tests.
  //       Hooks such as beforeEach go inside describe too.
  //       E2E (Playwright) is checked the same way by custom/e2e-test-in-describe.
  // NG:   test('returns null when there is less than one page', …)  // at the top level of the file
  // OK:   describe('makeNextCursor', () => { test('returns null when there is less than one page', …) })
  'vitest/require-top-level-describe': 'error',

  // =========================================================================
  // Enabled rules: stop typos, outdated APIs and dangerous APIs (the code already follows these)
  // =========================================================================

  // Why: do not keep conditions that always give the same result according to the types (needless ?. / ?? / if).
  //       Defensive code that contradicts the types means either the type is wrong or the code was left behind.
  // NG:   user?.id  // user can never be null
  // OK:   user.id
  'typescript/no-unnecessary-condition': 'error',

  // Why: type-only exports are `export type` (the export counterpart of consistent-type-imports).
  // NG:   export * from './auth'  // types only
  // OK:   export type * from './auth'
  'typescript/consistent-type-exports': 'error',

  // Why: no implicit coercions such as `!!x` / `+x` / `'' + x`; say what to convert to.
  // NG:   return !!record
  // OK:   return record !== undefined
  'no-implicit-coercion': 'error',

  // Why: do not pass functions straight to map / filter etc. They also receive the index and the array, and functions with more parameters misbehave.
  // NG:   ['1', '2'].map(parseInt)  // => [1, NaN]
  // OK:   rows.map((row) => NotificationDomain.makeNotification(row))
  'unicorn/no-array-callback-reference': 'error',

  // Why: compare objects in tests with toStrictEqual. toEqual misses undefined properties
  //       and class differences.
  // NG:   expect(meta).toEqual({ title: null })
  // OK:   expect(meta).toStrictEqual({ title: null })
  'vitest/prefer-strict-equal': 'error',

  // Why: catch `${}` written in a plain string (meant as a template literal, but never interpolated).
  // NG:   const path = '/users/${username}'
  // OK:   const path = `/users/${username}`
  'no-template-curly-in-string': 'error',

  // Why: no `javascript:` URLs (an entry point for XSS).
  // NG:   <a href="javascript:void(0)">
  // OK:   <button type="button" onClick={open}>
  'no-script-url': 'error',

  // Why: no new Function, which builds code from strings (as dangerous as eval).
  // NG:   new Function('a', 'return a + 1')
  // OK:   (a: number) => a + 1
  'no-new-func': 'error',

  // Why: no browser alert / confirm / prompt. Show notices as toasts and confirmations as dialogs.
  // NG:   if (confirm('Delete?')) remove()
  // OK:   <Modal open={confirmOpen} title="Delete?">…</Modal>
  'no-alert': 'error',

  // Why: do not return a value from a new Promise executor (it is discarded).
  // NG:   new Promise((resolve) => setTimeout(resolve, 100))  // returns the return value of setTimeout
  // OK:   new Promise((resolve) => { setTimeout(resolve, 100) })
  'no-promise-executor-return': 'error',

  // Why: do not return values wrapped in Promise.resolve / reject from Promise-returning functions (async can return them directly).
  // NG:   async function read() { return Promise.resolve(value) }
  // OK:   async function read() { return value }
  'unicorn/no-useless-promise-resolve-reject': 'error',
  'promise/no-return-wrap': 'error',

  // Why: no then inside then (use await, or chain the thens flat).
  // NG:   a().then(() => b().then(() => c()))
  // OK:   await a(); await b(); await c()
  'promise/no-nesting': 'error',

  // Why: handle failures with catch, not with the second argument of then (catch also sees failures inside then).
  // NG:   promise.then(onSuccess, onError)
  // OK:   promise.then(onSuccess).catch(onError)
  'promise/prefer-catch': 'error',

  // Why: wrap const etc. declared in a case in {} (otherwise the other cases can see them).
  // NG:   case 'like': const label = '…'
  // OK:   case 'like': { const label = '…' }
  'no-case-declarations': 'error',

  // Why: do not return values from a constructor (it changes the result of new).
  // NG:   constructor() { return {} }
  // OK:   constructor() { this.x = 1 }
  'no-constructor-return': 'error',

  // Why: check own properties with Object.hasOwn.
  // NG:   obj.hasOwnProperty('id') / Object.prototype.hasOwnProperty.call(obj, 'id')
  // OK:   Object.hasOwn(obj, 'id')
  'no-prototype-builtins': 'error',
  'prefer-object-has-own': 'error',

  // Why: create arrays, objects and primitives with literals (new Array(3) is an empty array of length 3).
  // NG:   new Array(1, 2) / new Object() / new String('a')
  // OK:   [1, 2] / {} / 'a'
  'no-array-constructor': 'error',
  'no-object-constructor': 'error',
  'no-new-wrappers': 'error',

  // Why: no assignment in the middle of an expression (indistinguishable from a mistyped comparison).
  // NG:   return (user.name = name) / a = b = 0 / (a(), b())
  // OK:   const next = { ...user, name } / one assignment per line
  'no-return-assign': 'error',
  'no-multi-assign': 'error',
  'no-sequences': 'error',

  // Why: no empty blocks (stops a catch from silently discarding a failure).
  // NG:   catch (error) {}
  // OK:   catch (error) { showError('Could not save') }
  'no-empty': 'error',

  // Why: give Symbols a description (you can tell which Symbol it is while debugging).
  // NG:   Symbol()
  // OK:   Symbol('session')
  'symbol-description': 'error',

  // Why: always give Errors a message. Use TypeError when a type check fails.
  // NG:   throw new Error() / if (typeof id !== 'string') throw new Error('…')
  // OK:   throw new Error('Post not found') / throw new TypeError('id must be a string')
  'unicorn/error-message': 'error',
  'unicorn/prefer-type-error': 'error',

  // Why: compare with undefined directly, without typeof.
  // NG:   if (typeof value === 'undefined')
  // OK:   if (value === undefined)
  'unicorn/no-typeof-undefined': 'error',

  // Why: spell the encoding name 'utf-8'.
  // NG:   new TextDecoder('UTF8')
  // OK:   new TextDecoder('utf-8')
  'unicorn/text-encoding-identifier-case': 'error',

  // Why: do not omit the separator of join (do not rely on the default ',').
  // NG:   tags.join()
  // OK:   tags.join(',')
  'unicorn/require-array-join-separator': 'error',

  // Why: do not use the second (this) argument of map etc.; use an arrow function.
  // NG:   items.map(function (item) { return this.x }, context)
  // OK:   items.map((item) => context.x)
  'unicorn/no-array-method-this-argument': 'error',

  // Why: do not use cloneElement / Children (hono/jsx has them too); pass props instead.
  // NG:   cloneElement(child, { onClick }) / Children.map(children, …)
  // OK:   <Item onClick={onClick} />
  'react/no-clone-element': 'error',
  'react/no-react-children': 'error',

  // Why: give components a name (it shows up in dev tools and error messages).
  // NG:   export default memo(() => <div />)
  // OK:   export function Post() { return <div /> }
  'react/display-name': 'error',

  // Why: component names are PascalCase.
  // NG:   <post_card />
  // OK:   <PostCard />
  'react/jsx-pascal-case': 'error',

  // Why: write ESM, not CommonJS / AMD. Imports go at the top of the file.
  // NG:   module.exports = { … } / define([...], …) / an import in the middle of the code
  // OK:   export const … / imports at the top of the file
  'import/no-commonjs': 'error',
  'import/no-amd': 'error',
  'import/first': 'error',

  // Why: no anonymous default exports (importers end up naming them inconsistently).
  // NG:   export default () => { … }
  // OK:   export default function Page() { … }
  'import/no-anonymous-default-export': 'error',

  // Why: use void only as a return type (in parameters or unions its meaning is vague).
  // NG:   type Callback = (value: void | string) => void
  // OK:   type Callback = (value?: string) => void
  'typescript/no-invalid-void-type': 'error',

  // Why: write type-only imports as `import type { … }` (`import { type A }` leaves the import at runtime).
  // NG:   import { type User } from './user'
  // OK:   import type { User } from './user'
  'typescript/no-import-type-side-effects': 'error',

  // Why: consistent type syntax (function types, constructor type arguments, inferrable types, overloads).
  // NG:   interface Fn { (): void } / const map: Map<string, number> = new Map() / const count: number = 0
  // OK:   type Fn = () => void / const map = new Map<string, number>() / const count = 0
  'typescript/prefer-function-type': 'error',
  'typescript/consistent-generic-constructors': 'error',
  'typescript/no-inferrable-types': 'error',
  'typescript/unified-signatures': 'error',
  'typescript/adjacent-overload-signatures': 'error',
  'typescript/ban-tslint-comment': 'error',

  // Why: type the initial value of reduce with a type argument, not with as.
  // NG:   items.reduce((acc, item) => …, {} as Record<string, number>)
  // OK:   items.reduce<Record<string, number>>((acc, item) => …, {})
  'typescript/prefer-reduce-type-parameter': 'error',

  // =========================================================================
  // Enabled rules: write code whose intent is clear (the code already follows these)
  // =========================================================================

  // Why: "is there at least one" is some, "flatten" is flat, "does it match" is test.
  // NG:   posts.find((post) => post.reposted) !== undefined / [].concat(...lists) / text.match(URL_RE) !== null
  // OK:   posts.some((post) => post.reposted) / lists.flat() / URL_RE.test(text)
  'unicorn/prefer-array-some': 'error',
  'unicorn/prefer-array-flat': 'error',
  'unicorn/prefer-regexp-test': 'error',

  // Why: use the newer APIs whose intent is clear.
  // NG:   text.trimLeft() / JSON.parse(JSON.stringify(value)) / new Response(JSON.stringify(body)) / x > y ? x : y
  // OK:   text.trimStart() / structuredClone(value) / Response.json(body) / Math.max(x, y)
  'unicorn/prefer-string-trim-start-end': 'error',
  'unicorn/prefer-structured-clone': 'error',
  'unicorn/prefer-response-static-json': 'error',
  'unicorn/prefer-math-min-max': 'error',

  // Why: write a ?? / || spelled as a ternary with the operator.
  // NG:   name ? name : 'guest'
  // OK:   name || 'guest'
  'unicorn/prefer-logical-operator-over-ternary': 'error',

  // Why: omit an unused catch binding.
  // NG:   catch (error) { return null }  // error is unused
  // OK:   catch { return null }
  'unicorn/prefer-optional-catch-binding': 'error',

  // Why: avoid hard-to-read forms (immediately invoked arrows, member access on an await result).
  // NG:   const value = (() => …)() / const { data } = (await res.json()).user
  // OK:   split into a named function / const body = await res.json()
  'unicorn/no-unreadable-iife': 'error',
  'unicorn/no-await-expression-member': 'error',

  // Why: consistent number literals.
  // NG:   1.0 / [...(cond ? list : '')]
  // OK:   1 / [...(cond ? list : [])]
  // The case of hex digits (0xff / 0xFF) is decided by oxfmt (it lowercases them), so
  // unicorn/number-literal-case (which requires uppercase) is not enabled. With both enabled,
  // lint fails after formatting.
  'unicorn/no-zero-fractions': 'error',
  'unicorn/consistent-empty-array-spread': 'error',

  // =========================================================================
  // Enabled rules: do not modify values (create and return new ones)
  // =========================================================================

  // Why: do not modify parameters, which changes the caller's value behind its back.
  // NG:   const normalize = (user) => { user.name = user.name.trim(); return user }
  // OK:   const normalize = (user) => ({ ...user, name: user.name.trim() })
  // props: true also stops modifying the properties of parameters (user.name = …).
  'no-param-reassign': ['error', { props: true }],

  // Why: stop functions created in a loop from referencing outer variables that the loop modifies.
  //       (they see the value at call time, not at creation time)
  // NG:   for (const item of items) { total += item.price; logs.push(() => total) }
  // OK:   const logs = items.map((item) => () => item.price)
  'no-loop-func': 'error',

  // Why: use spread instead of Object.assign, which mutates its first argument.
  // NG:   Object.assign({}, user, { name })
  // OK:   { ...user, name }
  'prefer-object-spread': 'error',

  // Why: pass arguments with spread, not .apply().
  // NG:   Math.max.apply(null, numbers)
  // OK:   Math.max(...numbers)
  'prefer-spread': 'error',

  // Why: convert to arrays with spread.
  // NG:   Array.from(set)
  // OK:   [...set]
  'unicorn/prefer-spread': 'error',

  // Why: do not build an object with reduce, updating it one key at a time.
  // NG:   pairs.reduce((obj, [key, value]) => ({ ...obj, [key]: value }), {})
  // OK:   Object.fromEntries(pairs)
  'unicorn/prefer-object-from-entries': 'error',

  // Why: private fields that are never reassigned are readonly, which says they do not change.
  // NG:   private client: Client
  // OK:   private readonly client: Client
  'typescript/prefer-readonly': 'error',

  // =========================================================================
  // Custom rules (details in ./custom.js)
  // =========================================================================

  // Why: tell schemas (built with z.*) apart by name.
  // NG:   const userSchema = z.object({ ... })
  // OK:   const UserSchema = z.object({ ... })
  'custom/schema-pascal-case': 'error',

  // Why: valibot form schemas document themselves too, the way custom/schema-meta makes zod do it.
  // NG:   v.object({ name: v.pipe(v.string(), v.nonEmpty()) })
  // OK:   v.object({ name: v.pipe(v.string(), v.nonEmpty(), v.description('Display name'), v.examples(['Alice'])) })
  'custom/valibot-meta': 'error',

  // Why: give schemas a description, so it is clear what they represent.
  // NG:   const UserIdSchema = z.string()
  // OK:   const UserIdSchema = z.string().meta({ description: 'User ID' })
  'custom/schema-meta': 'error',

  // Why: validated values cannot be modified (the parse result is typed Readonly).
  // .readonly() is shallow, so add it to every nested object / array too.
  // NG:   const UsersSchema = z.array(z.object({ name: z.string() })).readonly()
  // OK:   const UsersSchema = z.array(z.object({ name: z.string() }).readonly()).readonly()
  'custom/schema-readonly': 'error',

  // Why: z.object properties get a description too (that is what the generated docs show).
  // NG:   z.object({ feed: z.enum(['all', 'following']) })
  // OK:   z.object({ feed: z.enum(['all', 'following']).meta({ description: 'Feed to show' }) })
  'custom/schema-property-meta': 'error',

  // Why: string and number schemas carry a concrete example, so it is clear what value goes in.
  // NG:   z.string().meta({ description: 'User ID' })
  // OK:   z.string().meta({ description: 'User ID', example: 'u_01h...' })
  'custom/schema-example': 'error',

  // Why: check that the example matches the schema's type (a wrong example misleads the reader).
  // NG:   z.number().meta({ description: 'Count', example: '20' })
  // OK:   z.number().meta({ description: 'Count', example: 20 })
  'custom/schema-example-type': 'error',

  // Why: keep an object example in line with the schema's properties (no stale example after a property is added or the shape changes).
  // NG:   z.object({ ip: z.string(), userAgent: z.string() }).meta({ example: { ip: '203.0.113.1' } })
  // OK:   z.object({ ip: z.string(), userAgent: z.string() }).meta({ example: { ip: '203.0.113.1', userAgent: 'Mozilla/5.0' } })
  'custom/schema-example-shape': 'error',

  // Why: blank lines between schema declarations, so it is clear where one schema starts and ends.
  // NG:   const ASchema = z.string().meta({ ... })
  //       const BSchema = z.string().meta({ ... })
  // OK:   const ASchema = z.string().meta({ ... })
  //
  //       const BSchema = z.string().meta({ ... })
  'custom/schema-blank-line': 'error',

  // Why: names ending in UseCase / Service / Domain start uppercase, so they read as layer names.
  // NG:   const postService = { ... }
  // OK:   const PostService = { ... }
  'custom/layer-suffix-pascal-case': 'error',

  // Why: usecases do not call each other, so reading one usecase is enough to understand it.
  // NG:   usecases/posts.ts: import { readUser } from './users'
  // OK:   usecases/posts.ts: import * as UserService from '@/app/api/services'
  'custom/no-usecase-to-usecase': 'error',

  // Why: services do not call each other; combining them belongs in the usecase.
  // NG:   services/posts.ts: import { readUser } from './users'
  // OK:   usecases/posts.ts calls PostService and UserService in turn
  'custom/no-service-to-service': 'error',

  // Why: only usecases use domain (pure decisions). Not handlers, services, middleware or the frontend.
  // NG:   islands/post.tsx: import { makePost } from '@/app/api/domain'
  // OK:   usecases/posts.ts: import * as PostDomain from '@/app/api/domain'
  'custom/domain-only-from-usecases': 'error',
}

const lintOptions: NonNullable<OxlintConfig['options']> = {
  // Enable the rules that use type information.
  // Running out of memory makes the result look like 0 problems; when in doubt, rerun with GOMEMLIMIT=1000MiB.
  typeAware: true,
  // Type-check (like tsc) in the same run.
  typeCheck: true,
  // Report disable comments that are no longer needed.
  reportUnusedDisableDirectives: 'error',
}

// Files that are not linted (dependencies, build output, generated files).
const baseIgnore = [
  '**/node_modules/**',
  '**/dist/**',
  '**/.cloudflare/**',
  '**/*.gen.ts',
  'test-results/**',
  'playwright-report/**',
  '**/drizzle/**',
] as const

// ---------------------------------------------------------------------------
// preset
// ---------------------------------------------------------------------------

export type PresetOptions = {
  // true when the app uses Tailwind (sorts class names).
  tailwind?: boolean
  // The Tailwind stylesheet. Defaults to `./app/style.css`.
  stylesheet?: string
  // Extra paths ignored by both lint and fmt (e.g. files generated by external tools).
  extraIgnore?: string[]
  // Extra paths ignored by lint only (they are still formatted).
  lintIgnore?: string[]
}

export function preset(options: PresetOptions = {}) {
  const backend = 'app/api'
  const extraIgnore = options.extraIgnore ?? []
  const lintIgnore = options.lintIgnore ?? []

  // Generated files (hono-takibi from main.tsp, hekireki-drizzle from the schema).
  const generated = [
    `${backend}/routes/index.ts`,
    'app/db/schema.ts',
    'app/hooks/index.ts',
    'app/lib/client.ts',
  ] as const

  // Frontend code: server-rendered routes, hydrated islands, pure server components and their helpers.
  const front = ['app/routes/**', 'app/islands/**', 'app/components/**', 'app/utils/**']

  // Import restrictions per backend layer. Dependencies go one way: handlers -> usecases -> services -> infra.
  const layerOverrides = [
    // Why: a handler calls usecases only.
    // NG:   handlers/posts.ts: import * as PostService from '@/app/api/services'
    // OK:   handlers/posts.ts: import * as PostUseCase from '@/app/api/usecases'
    importBoundary(
      [`${backend}/handlers/**`],
      [
        ...dirGlobs('services', 'domain', 'infra', 'data', 'db'),
        ...pkgGlobs('drizzle-orm', 'zod'),
        'cloudflare:workers',
      ],
      'Handlers depend on usecases only. Services, domain, infra, bindings (cloudflare:workers), drizzle and zod all belong behind a usecase.',
    ),
    // Why: a usecase calls services and domain only. DB and R2 bindings (cloudflare:workers) are reached through a service.
    // NG:   usecases/posts.ts: import { db } from '@/app/api/infra'
    // OK:   usecases/posts.ts: import * as PostService from '@/app/api/services'
    importBoundary(
      [`${backend}/usecases/**`],
      [
        ...dirGlobs('handlers', 'middleware', 'infra', 'data', 'db'),
        ...pkgGlobs('drizzle-orm'),
        'cloudflare:workers',
      ],
      'Usecases may only call services and domain. Infra, bindings (cloudflare:workers) and drizzle belong behind a service.',
    ),
    // Why: a service uses infra (the DB) only. Decisions and date formatting happen in the usecase.
    // NG:   services/posts.ts: import { format } from 'date-fns'
    // OK:   services/posts.ts: import { db } from '@/app/api/infra'
    importBoundary(
      [`${backend}/services/**`],
      [...dirGlobs('handlers', 'usecases', 'middleware', 'domain'), ...pkgGlobs('date-fns')],
      'Services depend on infra (db, drizzle) only. Domain decisions and date formatting belong in a usecase.',
    ),
    // Why: middleware only does request pre-processing such as auth. Token verification is left to a
    //       service, processing that involves decisions (like a refresh) to a usecase, and the DB is never touched directly.
    // (The app has no app/api/middleware/ yet; this applies once one is added.)
    // NG:   middleware/index.ts: import { db } from '@/app/api/infra' / import * as PostDomain from '@/app/api/domain'
    // OK:   middleware/index.ts: import * as JwtService from '@/app/api/services' / import * as AuthUseCase from '@/app/api/usecases'
    importBoundary(
      [`${backend}/middleware/**`],
      [
        ...dirGlobs('handlers', 'domain', 'infra', 'data', 'db'),
        ...pkgGlobs('drizzle-orm'),
        'cloudflare:workers',
      ],
      'Middleware only does request pre-processing (auth). Verify tokens through a service; usecases, domain, infra, bindings (cloudflare:workers) and drizzle stay out.',
    ),
    // Why: api/index.ts only wires routes, handlers and middleware into the Hono app.
    // NG:   api/index.ts: import * as PostService from '@/app/api/services' / import { db } from '@/app/api/infra'
    // OK:   api/index.ts: import { getPostsRouteHandler } from '@/app/api/handlers'
    importBoundary(
      [`${backend}/index.ts`],
      [
        ...dirGlobs('usecases', 'services', 'domain', 'infra', 'data', 'db'),
        ...pkgGlobs('drizzle-orm'),
        'cloudflare:workers',
      ],
      'api/index.ts only wires routes, handlers and middleware into the app. Business logic, data access and bindings (cloudflare:workers) belong behind a handler.',
    ),
    // Imports in domain are limited by custom/domain-import-allowlist in the overrides below (only zod and domain).
    // A denylist (importBoundary) would leak every time a new library is added.
  ]

  // Why: the frontend does not import the backend. Islands are bundled for the browser, and routes and
  //       components talk to the API over HTTP just like the islands, through the generated contract.
  // NG:   import * as PostService from '@/app/api/services'
  // NG:   import { getPostsRoute } from '@/app/api/routes'  // imported as a value
  // OK:   import { useGetPosts } from '@/app/hooks'
  // OK:   import type { getPostsRoute } from '@/app/api/routes'
  // Exception: @/app/api/routes may be imported as types only. domain is forbidden by custom/domain-only-from-usecases.
  const backendFromFront = [
    ...dirGlobs(
      'api/handlers',
      'api/services',
      'api/usecases',
      'api/infra',
      'api/middleware',
      'api/errors',
    ),
    '@/app/api', // the Hono app itself
    '**/api/index',
    // app/data: the validated environment variables (secrets), server only.
    ...dirGlobs('db', 'data'),
    ...pkgGlobs('drizzle-orm'),
    'cloudflare:workers',
  ]
  const routesTypesOnly: RestrictedPath = {
    name: '@/app/api/routes',
    message:
      'Share the generated contract as types only; importing its values pulls the OpenAPI runtime into the client bundle.',
    allowTypeImports: true,
  }
  const frontOverride = importBoundary(
    ['app/islands/**'],
    backendFromFront,
    'Islands talk to the API over HTTP (generated SWR hooks / the shared client). Backend modules would end up in the client bundle.',
    [routesTypesOnly],
  )
  // Why: a HonoX route runs on the server only, so it may read its data straight from a usecase
  //       (no HTTP round trip to itself). It validates its params with its own zod schemas, not
  //       the generated contract: @/app/api/routes is types only, as in the islands. Everything
  //       below the usecases stays out of reach.
  // NG:   routes/wiki/[title].tsx: import * as PageService from '@/app/api/services'
  // OK:   routes/wiki/[title].tsx: import * as PageUseCase from '@/app/api/usecases'
  // NG:   routes/wiki/[title].tsx: import { PageTitleSchema } from '@/app/api/routes'
  const routesOverride = importBoundary(
    ['app/routes/**'],
    backendFromFront.filter((glob) => !glob.includes('api/usecases')),
    'Routes read data through usecases only. Handlers, services, data access and bindings stay behind them.',
    [routesTypesOnly],
  )
  // Why: app/routes/api/ is the HonoX route that mounts the Hono API app under /api, so it alone may
  //       import `@/app/api`. Everything behind the app stays out of reach.
  // OK:   routes/api/index.ts: import { app } from '@/app/api'
  // Why: app/routes/_middleware.ts registers the session middleware for every request (the pages
  //       and the API mounted at app/routes/api), so it alone may import @/app/api/middleware.
  // OK:   routes/_middleware.ts: import { sessionMiddleware } from '@/app/api/middleware'
  const routeMiddlewareOverride = importBoundary(
    ['app/routes/_middleware.ts'],
    backendFromFront.filter(
      (glob) => !glob.includes('api/usecases') && !glob.includes('api/middleware'),
    ),
    'The route middleware only registers @/app/api/middleware. Everything behind it stays out of reach.',
  )
  const apiMountOverride = importBoundary(
    ['app/routes/api/**'],
    backendFromFront.filter((glob) => glob !== '@/app/api'),
    'The API route only mounts the Hono app from @/app/api. Handlers, usecases, services and data access stay behind it.',
    [routesTypesOnly],
  )

  // Why: components/ holds pure server components only (props in, markup out).
  //       Data fetching, client state and the API belong in islands/; composition belongs in routes/.
  //       No hooks that read state, refs, context, form status or the request either (the same props render the same markup).
  // NG:   components/ui/Avatar.tsx: import { useGetMe } from '@/app/hooks'
  // NG:   components/Counter.tsx: import { useState } from 'hono/jsx'
  // NG:   components/Header.tsx: import { useRequestContext } from 'hono/jsx-renderer'
  // OK:   components/ui/Button.tsx: import type { PropsWithChildren } from 'hono/jsx'
  const componentsBoundary = [
    ...backendFromFront,
    '@/app/hooks',
    '@/app/hooks/**',
    '@/app/lib',
    '@/app/lib/**',
    '@/app/islands',
    '@/app/islands/**',
    ...pkgGlobs('swr', 'hono/client', 'honox'),
  ]
  const componentsMessage =
    'components/ holds pure server components only: props in, markup out. Data fetching, client state and the API belong in islands/; composition belongs in routes/.'
  const impureMessage =
    'components/ holds pure components only: the same props must render the same markup. Keep state, refs, context, form status and the request in islands/ or routes/ and pass the result in as props.'
  const impurePaths: RestrictedPath[] = [
    ...['hono/jsx', 'hono/jsx/dom'].map((name) => ({
      name,
      importNames: [
        'useState',
        'useReducer',
        'useRef',
        'useContext',
        'use',
        'useTransition',
        'useDeferredValue',
        'useActionState',
        'useOptimistic',
        'useSyncExternalStore',
        'useImperativeHandle',
        'useFormStatus',
      ],
      message: impureMessage,
    })),
    { name: 'hono/jsx-renderer', importNames: ['useRequestContext'], message: impureMessage },
  ]
  const componentsOverride = importBoundary(
    ['app/components/**'],
    componentsBoundary,
    componentsMessage,
    [routesTypesOnly, ...impurePaths],
  )
  // Why: components/ui/ holds single-responsibility parts only. A part that combines ui parts goes in components/*.tsx.
  // NG:   components/ui/SubmitButton.tsx: import { Button } from './Button'
  // OK:   components/SubmitButton.tsx: import { Button } from '@/app/components/ui/Button'
  const uiOverride = importBoundary(
    ['app/components/ui/**'],
    componentsBoundary,
    componentsMessage,
    [routesTypesOnly, ...impurePaths],
    [
      {
        group: ['@/app/components/**', './*'],
        message:
          'components/ui/ holds single-responsibility parts that do not use other components. Put a part that combines ui/ parts in components/*.tsx.',
      },
    ],
  )

  const lint: OxlintConfig = {
    plugins,
    // Resolved from the directory of vite.config.ts (the app root).
    jsPlugins: ['./lint/custom.js'],
    categories,
    ignorePatterns: [...baseIgnore, ...generated, ...extraIgnore, ...lintIgnore],
    rules,
    options: lintOptions,
    // When several overrides set the same rule, the later one wins. The order matters.
    overrides: [
      // Why: the RPC client (hc) is constructed in one place: app/lib/client.ts.
      // NG:   const client = hc<typeof api>('/api')  // constructed inside app/api or app/hooks
      // OK:   import { client } from '@/app/lib'
      // The whole backend and hooks get only this (the per-layer restrictions below override it).
      { files: [`${backend}/**`, 'app/hooks/**'], rules: onlyHonoClientBan },
      ...layerOverrides,
      frontOverride,
      routesOverride,
      routeMiddlewareOverride,
      apiMountOverride,
      componentsOverride,
      uiOverride,
      // Why: keep domain pure functions. Domain does not create the current time, random numbers or UUIDs.
      // NG:   domain/token.ts: return input.exp < Date.now() / 1000
      // NG:   domain/media.ts: return `${prefix}/${crypto.randomUUID()}`
      // OK:   return input.exp < input.now  // the time is read in the usecase / service and passed in
      // What comes in through imports (db, createId) is stopped by custom/domain-import-allowlist below.
      // Why: limit domain imports to zod and files of the same domain (anything not allowed is forbidden).
      // NG:   import { createId } from '@paralleldrive/cuid2' / import { Effect } from 'effect' / import { db } from '@/app/api/infra'
      // OK:   import * as z from 'zod' / import { makePost } from './post'
      // Why: domain does not touch the outside world (fetch / console / timers / async). Module-level let is stopped by custom/no-let.
      // NG:   console.log(post) / async function makePost() {}
      // OK:   export function isSameUser(input) { return input.userId === input.targetId }
      {
        files: [`${backend}/domain/**`],
        rules: {
          'custom/domain-import-allowlist': 'error',
          'custom/domain-no-nondeterminism': 'error',
          'custom/domain-no-side-effects': 'error',
          // Why: every pure domain function has a test (it can be verified with inputs and outputs alone).
          // NG:   only domain/media.ts exists
          // OK:   domain/media.ts and domain/media.test.ts both exist
          'custom/domain-require-test': 'error',
        },
      },
      // Why: do not silence type errors with type assertions (as / <T>). Give values a type by parsing them with Zod. as const is allowed.
      // NG:   const user = body as User
      // OK:   const user = UserSchema.parse(body)
      // Why: leave return types to inference (only type predicates and recursive functions may have one).
      // NG:   export function readPost(input: …): Effect.Effect<Post, NotFoundError>
      // OK:   export function readPost(input: …)
      {
        files: ['app/**'],
        rules: {
          // A built-in rule. as const is still allowed with assertionStyle: 'never'
          'typescript/consistent-type-assertions': ['error', { assertionStyle: 'never' }],
          'custom/no-return-type': 'error',
        },
      },
      // Frontend form schemas are not the contract and do not appear in the generated docs, so no description (.meta) is required.
      // When one is needed, write it as a TSDoc comment. The shape rules (schema-readonly etc.) still apply.
      // OK:   /** Mirrors PageCreate in main.tsp */ const PageFieldsSchema = z.object({ … }).readonly()
      {
        files: front,
        rules: {
          'custom/schema-meta': 'off',
          'custom/schema-property-meta': 'off',
          'custom/schema-example': 'off',
          'custom/schema-example-type': 'off',
          'custom/schema-example-shape': 'off',
        },
      },
      // Why: the UI does not call the API with fetch directly. Go through the generated SWR hooks / the shared client.
      // NG:   const res = await fetch('/api/pages')
      // OK:   const { data } = useGetPages({ query: { rows: 20 } })
      {
        files: front,
        rules: { 'custom/front-no-fetch': 'error' },
      },
      // Why: in the backend, only services send outgoing HTTP (touching the outside world is a service's job, like the DB or R2).
      // NG:   usecases/linkPreview.ts: await fetch(url)
      // OK:   readLinkPage in services/linkPreview.ts calls fetch
      {
        files: [
          `${backend}/handlers/**`,
          `${backend}/usecases/**`,
          `${backend}/middleware/**`,
          `${backend}/lib/**`,
          `${backend}/index.ts`,
        ],
        rules: { 'custom/backend-fetch-in-services': 'error' },
      },
      // Why: service fetch calls always pass redirect: 'manual' and signal (against SSRF, and for a timeout).
      // NG:   await fetch(url)
      // OK:   await fetch(url, { signal, redirect: 'manual' })
      {
        files: [`${backend}/services/**`],
        rules: { 'custom/service-fetch-options': 'error' },
      },
      // Why: name a layer barrel alias after the module that actually defines the function.
      // NG:   import * as Services from '@/app/api/services' / AuthService.createFollow(...)
      // OK:   import * as UserService from '@/app/api/services' → UserService.createFollow(...)
      {
        files: [`${backend}/**`],
        rules: { 'custom/layer-namespace-alias': 'error' },
      },
      // Why: accessibility of the UI. No buttons inside links. No elements visible only on hover
      //       (touch screens have no hover, and showing them on focus leaves them invisible there).
      // NG:   <a href="/"><button type="button">…</button></a> / class="opacity-0 group-hover:opacity-100"
      // OK:   <a href="/" class={…}>…</a> / class="bg-gray-800/75 hover:bg-gray-700" (always visible)
      {
        files: front,
        rules: {
          'custom/front-no-interactive-nesting': 'error',
          'custom/front-hover-only-visibility': 'error',
        },
      },
      // Why: no let, and no array methods that mutate in place. Build values with const and new values.
      // NG:   let total = 0 / items.push(item) / items.sort(byDate)
      // OK:   const total = items.reduce(...) / [...items, item] / items.toSorted(byDate)
      {
        files: ['app/**'],
        rules: {
          'custom/no-let': 'error',
          'custom/no-array-mutation': 'error',
          // Why: do not write to object properties (only ref.current is allowed).
          // NG:   user.name = name.trim() / delete user.password
          // OK:   const next = { ...user, name: name.trim() }
          'custom/no-property-assignment': 'error',
          // Why: make values that are not meant to change unchangeable in the type too.
          // Constant tables (module-level consts) and literals returned by domain / usecases / services get as const.
          // NG:   const sizes = { sm: 'h-8' } / return { authors, repostCounts }
          // OK:   const sizes = { sm: 'h-8' } as const / return { authors, repostCounts } as const
          'custom/require-as-const': 'error',
          // Why: no nested ternaries. Split branches into named consts.
          // NG:   isPending ? <Spinner /> : isWatching ? 'Unwatch' : 'Watch'
          // OK:   const label = isWatching ? 'Unwatch' : 'Watch'
          //       isPending ? <Spinner /> : label
          'no-nested-ternary': 'error',
        },
      },
      // Why: validate the success JSON with the schema generated from the contract (a usecase's value can drift
      //       at runtime). Errors (problems) are built from constants, so they are not parsed; as const leaves them to the type checker.
      //       Not only handlers return problems: middleware (401) and api/index.ts (422, 500) do too.
      // NG:   return c.json(page, 200) / c.json(NotFoundProblemSchema.parse({ … }), 404) / c.json({ … }, 404)
      // OK:   return c.json(ArticleSchema.parse(article), 200) / c.json({ … } as const, 404)
      {
        files: [`${backend}/handlers/**`, `${backend}/middleware/**`, `${backend}/index.ts`],
        rules: { 'custom/handler-response-parse': 'error' },
      },
      {
        // Why: a HonoX route reads its params and query the same way a handler does: validated, in one
        //       variable (`{ ...c.req.valid('param'), ...c.req.valid('query') }` when it has both).
        // NG:   const data = c.req.valid('param'); const query = c.req.valid('query')
        // OK:   const data = { ...c.req.valid('param'), ...c.req.valid('query') }
        files: ['app/routes/**'],
        rules: { 'custom/handler-request-valid': 'error' },
      },
      {
        files: [`${backend}/handlers/**`],
        rules: {
          // Why: a handler calls at most one usecase. One request = one usecase.
          // NG:   UserUseCase.readUser(...) and PostUseCase.readPosts(...) in one handler
          // OK:   combine them inside one usecase; the handler only maps its result to HTTP
          'custom/handler-one-usecase': 'error',
          // Why: a handler receives only values that passed the contract's validator, in one shape.
          // NG:   const body = await c.req.json()  /  const { id } = c.req.valid('param')
          // OK:   const data = c.req.valid('param')
          'custom/handler-request-valid': 'error',
          // Why: order failure branches by the status code they return, lowest first (the order of the responses in main.tsp).
          // NG:   Match.tag('DatabaseError', … 503), Match.tag('NotFoundError', … 404)
          // OK:   Match.tag('NotFoundError', … 404), Match.tag('DatabaseError', … 503)
          'custom/match-status-order': 'error',
        },
      },
      // Why: exported backend functions carry TSDoc. Usecases / services need @param input.xxx and @returns,
      //       domain also needs @example (an input and its output).
      // NG:   export function makeCursor(input: …) { … }   // no TSDoc
      // OK:   /** Build a cursor. @param input.sortAt - … @returns … @example … */
      {
        files: [
          `${backend}/handlers/**`,
          `${backend}/usecases/**`,
          `${backend}/services/**`,
          `${backend}/domain/**`,
          `${backend}/middleware/**`,
        ],
        rules: { 'custom/require-tsdoc': 'error' },
      },
      // Why: handler and usecase TSDoc carries a mermaid sequence diagram, so the flow of one request reads as a picture.
      // NG:   /** Delete a page. */ export function deletePage(...)
      // OK:   /** Delete a page. ```mermaid sequenceDiagram ... ``` */
      {
        files: [`${backend}/handlers/**`, `${backend}/usecases/**`],
        rules: { 'custom/require-sequence-diagram': 'error' },
      },
      // Why: do not represent "no value" with an empty string (the receiver ends up relying on "an empty string will fail").
      // NG:   createTotpSetup({ mfaToken: getCookie(c, 'mfa') ?? '' })
      // OK:   check it in middleware and return 401; pass only checked values to the usecase
      {
        files: [`${backend}/handlers/**`, `${backend}/usecases/**`, `${backend}/middleware/**`],
        rules: { 'custom/no-empty-string-fallback': 'error' },
      },
      // Why: write Effect so it reads like async / await (yield* and if inside Effect.gen).
      // NG:   Effect.succeed(key).pipe(Effect.tap((key) => upload(key)), Effect.tapError(() => cleanup()))
      // OK:   const result = yield* Effect.result(upload(key)); if (Result.isFailure(result)) { … }
      {
        files: [`${backend}/usecases/**`, `${backend}/services/**`, `${backend}/middleware/**`],
        rules: { 'custom/effect-generator-style': 'error' },
      },
      // Why: keep the calls written in a usecase's sequence diagram in line with the code (no removed calls left in the diagram).
      // NG:   the diagram has `U->>S: readUserById`, but the function never calls readUserById
      // OK:   the function names at the start of `->>` and `Note over` messages appear in the function
      {
        files: [`${backend}/usecases/**`],
        rules: { 'custom/sequence-diagram-calls': 'error' },
      },
      // Why: service TSDoc carries a mermaid diagram. A service that touches the DB uses an erDiagram (the tables, columns and keys it touches).
      // NG:   /** Read all pages. */ export function readPages(...) { … db.select() … }
      // OK:   /** Read all pages. ```mermaid erDiagram ... ``` */
      // OK:   services that do not touch the DB (hashing, R2, JWT) may use a flowchart etc.
      {
        files: [`${backend}/services/**`],
        rules: { 'custom/require-er-diagram': 'error' },
      },
      // Why: one shape for usecase / service / domain functions.
      // NG:   export function parseCursor(cursor: string)
      // OK:   export function parseCursor(input: z.infer<typeof ParseCursorInput>)  // ParseCursorInput is .readonly()
      {
        files: [`${backend}/usecases/**`, `${backend}/services/**`, `${backend}/domain/**`],
        rules: { 'custom/layer-function-shape': 'error' },
      },
      // Why: services touch the DB only inside the try of Effect.tryPromise, so every DB failure has a name.
      // NG:   return Effect.succeed(await db.select().from(pages))
      // OK:   return Effect.tryPromise({ try: () => db.select().from(pages), catch: (cause) => new DatabaseError({ cause }) })
      {
        files: [`${backend}/services/**`],
        rules: { 'custom/service-db-in-try': 'error' },
      },
      // Why: E2E (Playwright) tests and hooks go inside test.describe too.
      //       Unit tests are checked by vitest/require-top-level-describe, which does not recognize Playwright's test.describe.
      //       Matches nothing until an e2e/ folder exists.
      // NG:   test('a broken body returns 422', …)  // at the top level of the file
      // OK:   test.describe('input validation', () => { test('a broken body returns 422', …) })
      {
        files: ['e2e/**/*.spec.ts'],
        rules: { 'custom/e2e-test-in-describe': 'error' },
      },
      // Why: Workers have no process.env, so process is not used.
      // NG:   const secret = process.env.JWT_SECRET
      // OK:   import { env } from 'cloudflare:workers'
      //       const secret = env.JWT_SECRET
      {
        files: ['app/**'],
        rules: { 'no-restricted-globals': ['error', 'process'] },
      },
      // Tests may import across layers, and schemas inside tests need no description.
      // OK:   usecases/pages.test.ts: import { db } from '@/app/api/infra'
      // OK:   const Input = z.object({ id: z.string() })  // no .meta()
      {
        files: ['**/*.test.ts', '**/*.test.tsx'],
        rules: {
          ...onlyHonoClientBan,
          'custom/schema-meta': 'off',
          'custom/schema-readonly': 'off',
          'custom/schema-property-meta': 'off',
          'custom/schema-example': 'off',
          'custom/schema-example-type': 'off',
          'custom/schema-example-shape': 'off',
        },
      },
      // Backend-only rules (the frontend is out of scope: its components are PascalCase).
      {
        files: [`${backend}/**`],
        rules: {
          // Why: non-schema function and variable names are camelCase (constants may be UPPER_SNAKE).
          // NG:   function CreateUser() {}
          // OK:   function createUser() {}
          'custom/logic-camel-case': 'error',
          // Why: no throw in the backend. Failures show up in the type through Effect.fail and are handled by the handler's Match.exhaustive.
          // NG:   if (!page) throw new NotFoundError({ message: 'Page not found' })
          // OK:   if (!page) return yield* Effect.fail(new NotFoundError({ message: 'Page not found' }))
          'custom/no-throw': 'error',
          // Why: no try / catch in the backend. Name failures with Effect.tryPromise.
          // NG:   try { await db.insert(pages).values(row) } catch (error) { ... }
          // OK:   Effect.tryPromise({ try: () => db.insert(pages).values(row), catch: (cause) => new DatabaseError({ cause }) })
          'custom/no-try-catch': 'error',
          // Why: Effects are run only at the HTTP edge (handlers / middleware / api/index.ts).
          // NG:   usecases/pages.ts: await Effect.runPromise(PageService.readPage(...))
          // OK:   usecases/pages.ts: yield* PageService.readPage(...)
          'custom/effect-run-at-edge': 'error',
          // Why: failure handling ends with Match.exhaustive. No "everything else" branch with Match.orElse.
          // NG:   Match.value(error).pipe(Match.tag('NotFoundError', ...), Match.orElse(() => ...))
          // OK:   Match.value(error).pipe(Match.tag('NotFoundError', ...), ..., Match.exhaustive)
          'custom/match-exhaustive': 'error',
          // Why: no classes in the backend. The only ones allowed are Data.TaggedError in errors/.
          // NG:   class PageRepository { ... }
          // OK:   class NotFoundError extends Data.TaggedError('NotFoundError')<{ message: string }> {}
          'custom/no-class': 'error',
          // Why: do not swallow failures silently. When Effect.catch drops one, log it or turn it into another failure. No Effect.ignore.
          // NG:   deleteObject({ key }).pipe(Effect.catch(() => Effect.void))
          // OK:   deleteObject({ key }).pipe(Effect.catch((error) => Effect.logError('r2 delete failed', error.cause)))
          'custom/catch-must-log': 'error',
        },
      },
    ],
  }

  const fmt: OxfmtConfig = {
    ignorePatterns: [
      '**/node_modules/**',
      '**/dist/**',
      '**/.cloudflare/**',
      'drizzle/**',
      'api.md',
      // Generated files that are rebuilt on every dev / build run, so they are not formatted.
      '**/*.gen.ts',
      ...generated,
      ...extraIgnore,
    ],
    printWidth: 100,
    singleQuote: true,
    semi: false,
    sortPackageJson: true,
    sortImports: {},
    // Sort Tailwind class names, including inside cn('...') and friends.
    ...(options.tailwind === true
      ? {
          sortTailwindcss: {
            stylesheet: options.stylesheet ?? './app/style.css',
            functions: ['cn', 'clsx', 'cva', 'twMerge'],
          },
        }
      : {}),
  }

  return {
    lint,
    fmt,
    // On commit, run check --fix on the staged files only.
    staged: { '*.{js,ts,tsx}': 'vp check --fix' },
  }
}
