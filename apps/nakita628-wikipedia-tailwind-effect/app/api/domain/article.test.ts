import { describe, expect, test } from 'vite-plus/test'

import {
  makeArticle,
  makeLinkedKeys,
  makeRevisionSizes,
  makeRevisionSummary,
  makeRevisionView,
} from './article'

const page = { id: 'p1b2c3d4e5f6g7h8i9j0k1l2', namespace: 0, title: 'Hono_(web_framework)' }

const revision = {
  id: 'r1b2c3d4e5f6g7h8i9j0k1l2',
  parentId: null,
  body: 'Hono is a [[Web framework]] and not a [[Bird]].\n[[Category:Web frameworks]]',
  comment: 'Create the page',
  isMinor: false,
  byteSize: 72,
  byteDiff: 72,
  author: 'Alice',
  createdAt: new Date('2026-07-28T06:00:00.000Z'),
}

describe('makeRevisionSummary', () => {
  test('keeps everything but the body', () => {
    expect(makeRevisionSummary({ revision })).toStrictEqual({
      id: 'r1b2c3d4e5f6g7h8i9j0k1l2',
      parentId: null,
      comment: 'Create the page',
      isMinor: false,
      byteSize: 72,
      byteDiff: 72,
      author: 'Alice',
      createdAt: new Date('2026-07-28T06:00:00.000Z'),
    })
  })
})

describe('makeArticle', () => {
  test('renders the body, marks existing links and collects categories', () => {
    const article = makeArticle({ page, revision, existingKeys: ['0:Web_framework'] })
    expect(article.displayTitle).toBe('Hono (web framework)')
    expect(article.categories).toStrictEqual(['Web frameworks'])
    expect(article.latestRevision.id).toBe('r1b2c3d4e5f6g7h8i9j0k1l2')
    const links = article.blocks
      .flatMap((block) => block.inlines)
      .filter((inline) => inline.kind === 'link')
      .map((inline) => ({ target: inline.target, exists: inline.exists }))
    expect(links).toStrictEqual([
      { target: 'Web framework', exists: true },
      { target: 'Bird', exists: false },
    ])
  })
})

describe('makeRevisionView', () => {
  test('is the latest only when its ID is the current revision', () => {
    expect(
      makeRevisionView({ page, revision, latestRevisionId: revision.id, existingKeys: [] })
        .isLatest,
    ).toBe(true)
    expect(
      makeRevisionView({
        page,
        revision,
        latestRevisionId: 'r9z8y7x6w5v4u3t2s1r0q9p8',
        existingKeys: [],
      }).isLatest,
    ).toBe(false)
  })
})

describe('makeLinkedKeys', () => {
  test('lists each linked page once, with a normalized title', () => {
    expect(
      makeLinkedKeys({ body: '[[web framework]] and [[Web_framework]], [[Talk:Bird]]' }),
    ).toStrictEqual([
      { namespace: 0, title: 'Web_framework' },
      { namespace: 1, title: 'Bird' },
    ])
  })
})

describe('makeRevisionSizes', () => {
  test('counts UTF-8 bytes and the change from the parent', () => {
    expect(makeRevisionSizes({ body: '日本', parentByteSize: 2 })).toStrictEqual({
      byteSize: 6,
      byteDiff: 4,
    })
  })

  test('makes the whole size the change for a new page', () => {
    expect(makeRevisionSizes({ body: 'abc', parentByteSize: 0 })).toStrictEqual({
      byteSize: 3,
      byteDiff: 3,
    })
  })
})
