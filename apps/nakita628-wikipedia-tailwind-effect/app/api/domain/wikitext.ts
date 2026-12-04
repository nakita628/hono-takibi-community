/* oxlint-disable custom/no-let, custom/no-array-mutation, custom/no-property-assignment -- the wikitext parser is a line scanner that accumulates the open paragraph and list into buffers and flushes them at block boundaries; rebuilding the block list on every line would make it quadratic. */
import * as z from 'zod'

import {
  CATEGORY_PATTERN,
  HEADING_PATTERN,
  INLINE_PATTERN,
  REDIRECT_PATTERN,
} from '@/app/api/constants'

import * as TitleDomain from './title'

/** One inline element of a block: plain text, a link, or bold / italic text. */
type Inline = {
  kind: 'text' | 'link' | 'extlink' | 'bold' | 'italic'
  text: string
  target: string | null
  exists: boolean
}

const MakeWikiDocumentInput = z
  .object({
    body: z.string().meta({
      description: 'The body text as it was typed.',
      example: '== History ==\nHono was released in 2022.',
    }),
  })
  .readonly()
  .meta({
    description: 'Input for building wiki document',
    example: { body: '== History ==\nHono was released in 2022.' },
  })

/**
 * Parse wikitext into a renderable block list plus values derived from the body (links, categories, redirect target).
 *
 * Output is a block list, not an HTML string, and has no node that can represent raw HTML.
 * The renderer therefore does not need `dangerouslySetInnerHTML`, so XSS cannot enter structurally
 * (hono/jsx auto-escapes text).
 *
 * Only six notations are handled: `== heading ==` (h2–h4) / `''' bold '''` / `'' italic ''` /
 * `* bullet list` / `: blockquote` / `[[Page|label]]` · `[https://… label]`.
 * **Unknown notation is kept as text, not an error** — a saved body lives forever, so past bodies
 * must not break when notation is added later.
 *
 * `[[Category:Name]]` is collected as a category, not rendered; `#redirect [[Page]]`
 * at the start returns a redirect target. Link `exists` (red-link check) is always false here;
 * `makeResolvedBlocks` settles it (needs D1; domain stays pure).
 *
 * @param input.body - the original wikitext
 * @returns blocks: renderable block list (`exists` unresolved) / links: internal links from the body (deduped) / categories: belonging categories / redirectTo: normalized display title of the redirect target (null when not a redirect)
 * @example
 * ```ts
 * makeWikiDocument({ body: "== History ==\nSee [[Japan]].\n[[Category:Asia]]" })
 * // => { blocks: [heading "History", paragraph "See " + link "Japan"],
 * //      links: [{ namespace: 0, title: 'Japan' }], categories: ['Asia'], redirectTo: null }
 * ```
 */
export function makeWikiDocument(input: z.infer<typeof MakeWikiDocumentInput>) {
  const lines = input.body.replaceAll('\r\n', '\n').split('\n')
  const blocks: {
    kind: 'heading' | 'paragraph' | 'list' | 'quote'
    level: number
    anchor: string
    inlines: Inline[]
    items: { inlines: Inline[] }[]
  }[] = []
  const categories: string[] = []
  const anchorCounts = new Map<string, number>()

  let paragraph: string[] = []
  let items: string[] = []

  const flushParagraph = () => {
    if (paragraph.length === 0) return
    blocks.push({
      kind: 'paragraph',
      level: 0,
      anchor: '',
      inlines: makeInlines(paragraph.join(' ')),
      items: [],
    })
    paragraph = []
  }
  const flushItems = () => {
    if (items.length === 0) return
    blocks.push({
      kind: 'list',
      level: 0,
      anchor: '',
      inlines: [],
      items: items.map((item) => ({ inlines: makeInlines(item) }) as const),
    })
    items = []
  }

  for (const line of lines) {
    const stripped = line.replaceAll(CATEGORY_PATTERN, (_, name: string) => {
      const category = name.trim().replaceAll('_', ' ')
      if (category !== '' && !categories.includes(category)) categories.push(category)
      return ''
    })
    if (REDIRECT_PATTERN.test(stripped.trimStart())) continue
    const trimmed = stripped.trim()
    if (trimmed === '') {
      flushParagraph()
      flushItems()
      continue
    }
    const heading = HEADING_PATTERN.exec(trimmed)
    const headingText = (heading?.[2] ?? '').trim()
    if (heading !== null && headingText !== '') {
      flushParagraph()
      flushItems()
      const base = headingText.replaceAll(' ', '_')
      const seen = anchorCounts.get(base) ?? 0
      anchorCounts.set(base, seen + 1)
      blocks.push({
        kind: 'heading',
        level: (heading[1] ?? '==').length,
        anchor: seen === 0 ? base : `${base}_${seen + 1}`,
        inlines: makeInlines(headingText),
        items: [],
      })
      continue
    }
    if (trimmed.startsWith('*')) {
      flushParagraph()
      items.push(trimmed.slice(1).trim())
      continue
    }
    if (trimmed.startsWith(':')) {
      flushParagraph()
      flushItems()
      blocks.push({
        kind: 'quote',
        level: 0,
        anchor: '',
        inlines: makeInlines(trimmed.slice(1).trim()),
        items: [],
      })
      continue
    }
    flushItems()
    paragraph.push(trimmed)
  }
  flushParagraph()
  flushItems()

  // Deduplicated by `namespace:title`; a link whose title normalizes to nothing is dropped.
  const links = [
    ...new Map(
      blocks
        .flatMap(
          (block) => [...block.inlines, ...block.items.flatMap((item) => item.inlines)] as const,
        )
        .flatMap((inline) =>
          inline.kind === 'link' && inline.target !== null
            ? ([TitleDomain.makeTitleKey({ title: inline.target, namespace: 0 })] as const)
            : ([] as const),
        )
        .filter((link) => link.title !== '')
        .map((link) => [`${link.namespace}:${link.title}`, link] as const),
    ).values(),
  ] as const

  return {
    blocks,
    links,
    categories,
    redirectTo: makeRedirectTarget(input.body),
  } as const
}

/**
 * Split one line of text into inline elements. Unmatched spans stay as plain text, so unknown
 * or broken notation (unclosed `[[`) is displayed without losing information.
 *
 * File-local helper; internal-link `exists` is always false (resolution is the caller's job).
 */
/**
 * The normalized display title a `#REDIRECT [[...]]` body points to (`[[talk:x|label]]` -> `Talk:X`),
 * so the reader lands on the canonical URL; null when the body is not a redirect.
 */
function makeRedirectTarget(body: string) {
  const redirect = REDIRECT_PATTERN.exec(body.trimStart())
  if (redirect === null) return null
  const key = TitleDomain.makeTitleKey({
    title: (redirect[1] ?? '').split('|')[0] ?? '',
    namespace: 0,
  })
  return key.title === '' ? null : TitleDomain.makeDisplayTitle(key)
}

function makeInlines(text: string) {
  const inlines: Inline[] = []

  let cursor = 0
  INLINE_PATTERN.lastIndex = 0
  for (
    let matched = INLINE_PATTERN.exec(text);
    matched !== null;
    matched = INLINE_PATTERN.exec(text)
  ) {
    if (matched.index > cursor) {
      inlines.push({
        kind: 'text',
        text: text.slice(cursor, matched.index),
        target: null,
        exists: false,
      })
    }
    const [, wikilink, url, urlLabel, bold, italic] = matched
    if (wikilink !== undefined) {
      const separator = wikilink.indexOf('|')
      const target = (separator === -1 ? wikilink : wikilink.slice(0, separator)).trim()
      const label = separator === -1 ? target : wikilink.slice(separator + 1).trim()
      inlines.push({
        kind: 'link',
        text: label === '' ? target : label,
        target: target.replaceAll('_', ' '),
        exists: false,
      })
    } else if (url !== undefined) {
      inlines.push({
        kind: 'extlink',
        text: urlLabel === undefined || urlLabel.trim() === '' ? url : urlLabel.trim(),
        target: url,
        exists: false,
      })
    } else if (bold !== undefined) {
      inlines.push({ kind: 'bold', text: bold, target: null, exists: false })
    } else if (italic !== undefined) {
      inlines.push({ kind: 'italic', text: italic, target: null, exists: false })
    }
    cursor = matched.index + matched[0].length
  }
  if (cursor < text.length) {
    inlines.push({ kind: 'text', text: text.slice(cursor), target: null, exists: false })
  }
  return inlines
}

const MakeResolvedBlocksInput = z
  .object({
    blocks: z
      .array(
        z
          .object({
            kind: z.enum(['heading', 'paragraph', 'list', 'quote']),
            level: z.number(),
            anchor: z.string(),
            inlines: z
              .array(
                z
                  .object({
                    kind: z.enum(['text', 'link', 'extlink', 'bold', 'italic']),
                    text: z.string(),
                    target: z.string().nullable(),
                    exists: z.boolean(),
                  })
                  .readonly(),
              )
              .readonly(),
            items: z
              .array(
                z
                  .object({
                    inlines: z
                      .array(
                        z
                          .object({
                            kind: z.enum(['text', 'link', 'extlink', 'bold', 'italic']),
                            text: z.string(),
                            target: z.string().nullable(),
                            exists: z.boolean(),
                          })
                          .readonly(),
                      )
                      .readonly(),
                  })
                  .readonly(),
              )
              .readonly(),
          })
          .readonly(),
      )
      .readonly()
      .meta({
        description: 'The parsed wikitext, one entry per block.',
        example: [
          {
            kind: 'paragraph',
            level: 0,
            anchor: '',
            inlines: [{ kind: 'link', text: 'Japan', target: 'Japan', exists: false }],
            items: [],
          },
        ],
      }),
    existingKeys: z
      .array(z.string())
      .readonly()
      .meta({
        description: 'Keys (`namespace:title`) of the linked pages that exist.',
        example: ['0:Japan'],
      }),
  })
  .readonly()
  .meta({
    description: 'Input for building resolved blocks',
    example: {
      blocks: [
        {
          kind: 'paragraph',
          level: 0,
          anchor: '',
          inlines: [{ kind: 'link', text: 'Japan', target: 'Japan', exists: false }],
          items: [],
        },
      ],
      existingKeys: ['0:Japan'],
    },
  })

/**
 * Write whether each internal link's target page exists (red link / blue link), and replace its
 * target with the normalized display title (`[[hono]]` links to `Hono`), so the link goes straight
 * to the page's canonical URL. The exists set is `${namespace}:${normalizedTitle}` — fetching D1
 * is the usecase's job; domain stays pure.
 *
 * @param input.blocks - block list from `makeWikiDocument`
 * @param input.existingKeys - keys of the pages that exist (form `0:Japan`)
 * @returns the block list with `exists` resolved and link targets normalized
 * @example
 * ```ts
 * makeResolvedBlocks({ blocks: makeWikiDocument({ body: '[[Japan]]' }).blocks, existingKeys: ['0:Japan'] })
 * // => [{ kind: 'paragraph', inlines: [{ kind: 'link', text: 'Japan', target: 'Japan', exists: true }], ... }]
 * ```
 */
export function makeResolvedBlocks(input: z.infer<typeof MakeResolvedBlocksInput>) {
  const resolve = (inline: Inline) => {
    if (inline.kind !== 'link' || inline.target === null) return { ...inline } as const
    const key = TitleDomain.makeTitleKey({ title: inline.target, namespace: 0 })
    if (key.title === '') return { ...inline } as const
    return {
      ...inline,
      // The normalized title, so the link goes straight to the page's canonical URL.
      target: TitleDomain.makeDisplayTitle(key),
      exists: input.existingKeys.includes(`${key.namespace}:${key.title}`),
    } as const
  }
  return input.blocks.map(
    (block) =>
      ({
        ...block,
        inlines: block.inlines.map(resolve),
        items: block.items.map((item) => ({ inlines: item.inlines.map(resolve) }) as const),
      }) as const,
  )
}
