import * as z from 'zod'

import { NAMESPACE_PREFIXES } from '@/app/api/constants'

const MakeTitleKeyInput = z
  .object({
    title: z.string().meta({
      description: 'The heading this is listed and linked by.',
      example: 'Hono (web framework)',
    }),
    namespace: z.number().meta({
      description: 'Which wiki namespace this is: 0 for articles, 1 for talk.',
      example: 0,
    }),
  })
  .readonly()
  .meta({
    description: 'Input for building title key',
    example: { title: 'Hono (web framework)', namespace: 1 },
  })

/**
 * Normalize a title and split off a namespace prefix.
 * The output `title` becomes the D1 `pages(namespace, title)` unique key and the URL entity,
 * so this decision cannot change later (changing it would rewrite every page's identity).
 *
 * Normalize matches MediaWiki in four steps:
 * `_` back to spaces → trim and collapse runs of spaces → capitalize the first character →
 * replace spaces with `_`. A prefixed title such as `Talk:Japan` splits the namespace;
 * an unrecognized prefix (`When:5pm`) is kept as part of the title.
 *
 * When there is no prefix, the input `namespace` is returned as-is, so the caller need not
 * distinguish "namespace chosen in the form" from "namespace written in the title".
 *
 * @param input.title - the raw title
 * @param input.namespace - namespace used when there is no prefix
 * @returns namespace: settled namespace / title: normalized title (spaces are `_`; may be empty)
 * @example
 * ```ts
 * makeTitleKey({ title: ' hono  (web framework) ', namespace: 0 })
 * // => { namespace: 0, title: 'Hono_(web_framework)' }
 * makeTitleKey({ title: 'talk:Japan', namespace: 0 }) // => { namespace: 1, title: 'Japan' }
 * ```
 */
export function makeTitleKey(input: z.infer<typeof MakeTitleKeyInput>) {
  const spaced = input.title.replaceAll('_', ' ').trim().replaceAll(/\s+/gu, ' ')
  const separator = spaced.indexOf(':')
  const candidate = separator === -1 ? '' : spaced.slice(0, separator).trim()
  const matched = NAMESPACE_PREFIXES.find(
    (entry) => entry.prefix !== '' && entry.prefix.toLowerCase() === candidate.toLowerCase(),
  )
  const rest = matched === undefined ? spaced : spaced.slice(separator + 1).trim()
  // `u` makes `.` take the whole first code point, not half of a surrogate pair.
  const capitalized = rest.replace(/^./u, (first) => first.toUpperCase())
  return {
    namespace: matched?.namespace ?? input.namespace,
    title: capitalized.replaceAll(' ', '_'),
  } as const
}

const MakeDisplayTitleInput = z
  .object({
    namespace: z.number().meta({
      description: 'Which wiki namespace this is: 0 for articles, 1 for talk.',
      example: 0,
    }),
    title: z.string().meta({
      description: 'The heading this is listed and linked by.',
      example: 'Hono (web framework)',
    }),
  })
  .readonly()
  .meta({
    description: 'Input for building display title',
    example: { namespace: 1, title: 'Hono (web framework)' },
  })

/**
 * Restore a normalized title for display (`_` → space, prepend the namespace prefix).
 * Unknown namespace numbers return the title with no prefix.
 *
 * @param input.namespace - namespace
 * @param input.title - normalized title
 * @returns the display title
 * @example
 * ```ts
 * makeDisplayTitle({ namespace: 1, title: 'Hono_(web_framework)' }) // => 'Talk:Hono (web framework)'
 * ```
 */
export function makeDisplayTitle(input: z.infer<typeof MakeDisplayTitleInput>) {
  const prefix = NAMESPACE_PREFIXES.find((entry) => entry.namespace === input.namespace)?.prefix
  const spaced = input.title.replaceAll('_', ' ')
  return prefix === undefined || prefix === '' ? spaced : `${prefix}:${spaced}`
}

const ReadNamespaceSupportInput = z
  .object({
    namespace: z.number().meta({
      description: 'Which wiki namespace this is: 0 for articles, 1 for talk.',
      example: 0,
    }),
  })
  .readonly()
  .meta({ description: 'Input for reading namespace support', example: { namespace: 1 } })

/**
 * Whether this wiki handles that namespace. The contract (`main.tsp`) only admits integers 0–15,
 * but some numbers exist only as numbering (e.g. 6/7 File) with no entity, so the settled set lives here.
 *
 * @param input.namespace - namespace to check
 * @returns `true` if the namespace is handled
 * @example
 * ```ts
 * readNamespaceSupport({ namespace: 1 }) // => true
 * readNamespaceSupport({ namespace: 6 }) // => false
 * ```
 */
export function readNamespaceSupport(input: z.infer<typeof ReadNamespaceSupportInput>) {
  return NAMESPACE_PREFIXES.some((entry) => entry.namespace === input.namespace)
}
