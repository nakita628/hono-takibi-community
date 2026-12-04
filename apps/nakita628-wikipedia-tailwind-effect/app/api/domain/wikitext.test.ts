import { describe, expect, test } from 'vite-plus/test'

import { makeResolvedBlocks, makeWikiDocument } from './wikitext'

const text = (value: string) => ({ kind: 'text', text: value, target: null, exists: false })

describe('makeWikiDocument (blocks)', () => {
  test('a plain single line becomes one paragraph', () => {
    expect(makeWikiDocument({ body: 'The macaque is a primate.' }).blocks).toStrictEqual([
      {
        kind: 'paragraph',
        level: 0,
        anchor: '',
        inlines: [text('The macaque is a primate.')],
        items: [],
      },
    ])
  })

  test('consecutive lines fold into one paragraph, split by a blank line', () => {
    expect(makeWikiDocument({ body: 'a\nb\n\nc' }).blocks).toStrictEqual([
      { kind: 'paragraph', level: 0, anchor: '', inlines: [text('a b')], items: [] },
      { kind: 'paragraph', level: 0, anchor: '', inlines: [text('c')], items: [] },
    ])
  })

  test('== Overview == becomes a level 2 heading, trimming surrounding whitespace', () => {
    expect(makeWikiDocument({ body: '== Overview ==' }).blocks).toStrictEqual([
      { kind: 'heading', level: 2, anchor: 'Overview', inlines: [text('Overview')], items: [] },
    ])
  })

  test('a lone = Title = is not treated as a heading, but as a paragraph', () => {
    expect(makeWikiDocument({ body: '= Title =' }).blocks[0]?.kind).toBe('paragraph')
  })

  test('same-name headings get their anchors uniquified with a running number', () => {
    const blocks = makeWikiDocument({ body: '== Overview ==\n\n== Overview ==' }).blocks
    expect(blocks.map((block) => block.anchor)).toStrictEqual(['Overview', 'Overview_2'])
  })

  test('a heading anchor turns spaces into _', () => {
    expect(makeWikiDocument({ body: '== Ecology and distribution ==' }).blocks[0]?.anchor).toBe(
      'Ecology_and_distribution',
    )
  })

  test('consecutive * lines fold into one list', () => {
    expect(makeWikiDocument({ body: '* a\n* b' }).blocks).toStrictEqual([
      {
        kind: 'list',
        level: 0,
        anchor: '',
        inlines: [],
        items: [{ inlines: [text('a')] }, { inlines: [text('b')] }],
      },
    ])
  })

  test('a blank line splits a list into two', () => {
    expect(makeWikiDocument({ body: '* a\n\n* b' }).blocks).toHaveLength(2)
  })

  test('a line starting with : becomes a quote', () => {
    expect(makeWikiDocument({ body: ': quote text' }).blocks[0]?.kind).toBe('quote')
  })
})

describe('makeWikiDocument (inline)', () => {
  test('[[Bird]] becomes a link whose target and display text are the same', () => {
    expect(makeWikiDocument({ body: '[[Bird]]' }).blocks[0]?.inlines).toStrictEqual([
      { kind: 'link', text: 'Bird', target: 'Bird', exists: false },
    ])
  })

  test('[[Bird|Avian]] separates the target and the display text', () => {
    expect(makeWikiDocument({ body: '[[Bird|Avian]]' }).blocks[0]?.inlines).toStrictEqual([
      { kind: 'link', text: 'Avian', target: 'Bird', exists: false },
    ])
  })

  test('a second and later | is included in the display side', () => {
    expect(makeWikiDocument({ body: '[[Bird|Avian|Winged]]' }).blocks[0]?.inlines[0]?.text).toBe(
      'Avian|Winged',
    )
  })

  test('a link mid-sentence becomes 3 elements, keeping the surrounding text', () => {
    expect(
      makeWikiDocument({ body: 'The story of a [[Bird|winged]] creature.' }).blocks[0]?.inlines,
    ).toStrictEqual([
      text('The story of a '),
      { kind: 'link', text: 'winged', target: 'Bird', exists: false },
      text(' creature.'),
    ])
  })

  test('an unclosed [[Bird is kept as plain text (does not drop unknown/broken notation)', () => {
    expect(makeWikiDocument({ body: 'unclosed[[Bird' }).blocks[0]?.inlines).toStrictEqual([
      text('unclosed[[Bird'),
    ])
  })

  test("''' becomes bold, '' becomes italic (''' does not split into '')", () => {
    expect(
      makeWikiDocument({ body: "'''bold text'''and''italic text''" }).blocks[0]?.inlines,
    ).toStrictEqual([
      { kind: 'bold', text: 'bold text', target: null, exists: false },
      text('and'),
      { kind: 'italic', text: 'italic text', target: null, exists: false },
    ])
  })

  test('an external link shows its label if present, otherwise the URL', () => {
    expect(
      makeWikiDocument({ body: '[https://example.com Example]' }).blocks[0]?.inlines,
    ).toStrictEqual([
      { kind: 'extlink', text: 'Example', target: 'https://example.com', exists: false },
    ])
    expect(makeWikiDocument({ body: '[https://example.com]' }).blocks[0]?.inlines[0]?.text).toBe(
      'https://example.com',
    )
  })
})

describe('makeWikiDocument (derived values)', () => {
  test('[[Category:Name]] is collected as a category, not rendered', () => {
    const document = makeWikiDocument({ body: 'Body\n[[Category:Mammal]]' })
    expect(document.categories).toStrictEqual(['Mammal'])
    expect(document.blocks).toHaveLength(1)
  })

  test('writing the same category twice still counts as one', () => {
    expect(
      makeWikiDocument({ body: '[[Category:Mammal]][[Category:Mammal]]' }).categories,
    ).toStrictEqual(['Mammal'])
  })

  test('#REDIRECT returns the redirect target and does not render it as body', () => {
    const document = makeWikiDocument({ body: '#REDIRECT [[Target Page]]' })
    expect(document.redirectTo).toBe('Target Page')
    expect(document.blocks).toStrictEqual([])
  })

  test('redirectTo is the normalized title of the target, without a label', () => {
    expect(makeWikiDocument({ body: '#redirect [[talk:hono  web|label]]' }).redirectTo).toBe(
      'Talk:Hono web',
    )
  })

  test('redirectTo is null for a non-redirect page', () => {
    expect(makeWikiDocument({ body: 'Body' }).redirectTo).toBeNull()
  })

  test('returns internal links deduplicated, including their namespace', () => {
    expect(
      makeWikiDocument({ body: '[[Bird]] and [[Bird|Avian]] and [[Talk:Bird]]' }).links,
    ).toStrictEqual([
      { namespace: 0, title: 'Bird' },
      { namespace: 1, title: 'Bird' },
    ])
  })

  test('external links are not counted as internal links', () => {
    expect(makeWikiDocument({ body: '[https://example.com Example]' }).links).toStrictEqual([])
  })
})

describe('makeResolvedBlocks', () => {
  test('only existing links get exists = true (red-link / blue-link judgment)', () => {
    const document = makeWikiDocument({ body: '[[Bird]] and [[Dinosaur]]' })
    const resolved = makeResolvedBlocks({ blocks: document.blocks, existingKeys: ['0:Bird'] })
    expect(resolved[0]?.inlines.map((inline) => inline.exists)).toStrictEqual([true, false, false])
  })

  test('replaces a link target with the normalized title, keeping the label', () => {
    const wiki = makeWikiDocument({ body: '[[hono  framework|the framework]] [[talk:bird]]' })
    const resolved = makeResolvedBlocks({ blocks: wiki.blocks, existingKeys: [] })
    expect(
      resolved[0]?.inlines
        .filter((inline) => inline.kind === 'link')
        .map((inline) => [inline.text, inline.target]),
    ).toStrictEqual([
      ['the framework', 'Hono framework'],
      ['talk:bird', 'Talk:Bird'],
    ])
  })

  test('resolves links inside list items too', () => {
    const document = makeWikiDocument({ body: '* [[Bird]]' })
    const resolved = makeResolvedBlocks({ blocks: document.blocks, existingKeys: ['0:Bird'] })
    expect(resolved[0]?.items[0]?.inlines[0]?.exists).toBe(true)
  })

  test('does not set exists for external links', () => {
    const document = makeWikiDocument({ body: '[https://example.com Example]' })
    const resolved = makeResolvedBlocks({ blocks: document.blocks, existingKeys: [] })
    expect(resolved[0]?.inlines[0]?.exists).toBe(false)
  })
})

describe('makeWikiDocument on hostile input', () => {
  // Each body is at the 200,000-character limit and is built to make a backtracking pattern
  // rescan the line. A linear parser finishes in milliseconds; the old heading pattern took
  // 45 s on a 4,000-character line of spaces.
  const bodies = {
    'heading of spaces': `==${' '.repeat(199_997)}x`,
    'unclosed external link': `[http://a${' '.repeat(199_991)}`,
    'repeated unclosed external links': '[http://a '.repeat(20_000),
    'url of brackets': '[http://a'.repeat(22_222),
    'unclosed category': `[[Category:${' '.repeat(199_989)}`,
    'unclosed internal links': '[['.repeat(100_000),
  }
  for (const [name, body] of Object.entries(bodies)) {
    test(`parses ${name} in linear time`, () => {
      const start = performance.now()
      makeWikiDocument({ body })
      expect(performance.now() - start).toBeLessThan(1000)
    })
  }

  test('still reads headings, labels and categories written with extra spaces', () => {
    const document = makeWikiDocument({
      body: '==   Spaced   ==\n[https://hono.dev    Hono site]\n[[Category :  Web ]]',
    })
    expect(document.blocks.map((block) => block.kind)).toStrictEqual(['heading', 'paragraph'])
    expect(document.blocks[0]?.anchor).toBe('Spaced')
    expect(document.blocks[1]?.inlines[0]).toStrictEqual({
      kind: 'extlink',
      text: 'Hono site',
      target: 'https://hono.dev',
      exists: false,
    })
    expect(document.categories).toStrictEqual(['Web'])
  })
})
