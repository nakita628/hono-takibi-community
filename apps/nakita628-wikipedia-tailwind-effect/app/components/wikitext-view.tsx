// Inline runs and blocks are a positional split of one wikitext body: the same text can repeat and
// nothing carries an id of its own, so the position is the identity here.
// oxlint-disable react/no-array-index-key
import { makeWikiPath } from '@/app/components/wiki-path'

/** One inline element of a rendered body (`Inline` in the contract). */
type WikiInline = {
  readonly kind: string
  readonly text: string
  readonly target: string | null
  readonly exists: boolean
}

/** A rendered body (`Block[]` in the contract). */
export type WikiBlocks = readonly {
  readonly kind: string
  readonly level: number
  readonly anchor: string
  readonly inlines: readonly WikiInline[]
  readonly items: readonly { readonly inlines: readonly WikiInline[] }[]
}[]

/**
 * Render one inline element. An internal link to a missing page is a red link that opens the
 * editor; an external link opens in a new tab without passing the opener.
 */
function Inline({ inline }: { inline: WikiInline }) {
  if (inline.kind === 'link') {
    return (
      <a
        class={inline.exists ? undefined : 'new'}
        title={inline.exists ? undefined : `${inline.target ?? ''} (page does not exist)`}
        href={makeWikiPath(inline.target ?? inline.text, inline.exists ? '' : '/edit')}
      >
        {inline.text}
      </a>
    )
  }
  if (inline.kind === 'extlink') {
    return (
      <a href={inline.target ?? '#'} rel="nofollow noopener" target="_blank">
        {inline.text}
      </a>
    )
  }
  if (inline.kind === 'bold') {
    return <b>{inline.text}</b>
  }
  if (inline.kind === 'italic') {
    return <i>{inline.text}</i>
  }
  return <span>{inline.text}</span>
}

/** Render a run of inline elements. */
function Inlines({ inlines }: { inlines: readonly WikiInline[] }) {
  return (
    <>
      {inlines.map((inline, index) => (
        <Inline key={index} inline={inline} />
      ))}
    </>
  )
}

/** Render one block: a heading (h2-h4, with its anchor), a bullet list, a quote or a paragraph. */
function Block({ block }: { block: WikiBlocks[number] }) {
  if (block.kind === 'heading') {
    // The parser emits levels 2-4 only.
    const Heading = (['h2', 'h3', 'h4'] as const)[block.level - 2] ?? 'h4'
    return (
      <Heading id={block.anchor}>
        <Inlines inlines={block.inlines} />
      </Heading>
    )
  }
  if (block.kind === 'list') {
    return (
      <ul>
        {block.items.map((item, index) => (
          <li key={index}>
            <Inlines inlines={item.inlines} />
          </li>
        ))}
      </ul>
    )
  }
  if (block.kind === 'quote') {
    return (
      <blockquote>
        <Inlines inlines={block.inlines} />
      </blockquote>
    )
  }
  return (
    <p>
      <Inlines inlines={block.inlines} />
    </p>
  )
}

/**
 * Render a parsed wikitext body. The body arrives as blocks, never as HTML, so nothing here sets
 * raw HTML: hono/jsx escapes every text, and markup in a body cannot inject elements.
 */
export default function WikitextView({ blocks }: { blocks: WikiBlocks }) {
  return (
    <div class="wikitext">
      {blocks.map((block, index) => (
        <Block key={index} block={block} />
      ))}
    </div>
  )
}
