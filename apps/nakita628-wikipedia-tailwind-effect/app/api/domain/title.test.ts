import { describe, expect, test } from 'vite-plus/test'

import { makeDisplayTitle, makeTitleKey, readNamespaceSupport } from './title'

const ns = (value: number) => value
const title = (value: string) => value

describe('makeTitleKey', () => {
  test('trims surrounding whitespace, folds internal whitespace into _, and capitalizes the first character', () => {
    expect(makeTitleKey({ title: ' hono usage guide ', namespace: ns(0) })).toStrictEqual({
      namespace: 0,
      title: 'Hono_usage_guide',
    })
  })

  test('_ and whitespace normalize to the same title (keeps the URL and form input consistent)', () => {
    expect(makeTitleKey({ title: 'Cats Dogs', namespace: ns(0) }).title).toBe(
      makeTitleKey({ title: 'Cats_Dogs', namespace: ns(0) }).title,
    )
  })

  test("a Japanese title's first character does not change under capitalization", () => {
    expect(makeTitleKey({ title: '日本語', namespace: ns(0) }).title).toBe('日本語')
  })

  test('capitalizes a first character outside the BMP as one code point', () => {
    expect(makeTitleKey({ title: '\u{10428}x', namespace: 0 })).toStrictEqual({
      namespace: 0,
      title: '\u{10400}x',
    })
  })

  test('a known prefix is split off as the namespace', () => {
    expect(makeTitleKey({ title: 'Talk:Mammal', namespace: ns(0) })).toStrictEqual({
      namespace: 1,
      title: 'Mammal',
    })
  })

  test('prefix matching is case-insensitive', () => {
    expect(makeTitleKey({ title: 'category:Mammal', namespace: ns(0) }).namespace).toBe(14)
  })

  test('an unknown prefix is kept as part of the title', () => {
    expect(makeTitleKey({ title: 'When:5pm', namespace: ns(0) })).toStrictEqual({
      namespace: 0,
      title: 'When:5pm',
    })
  })

  test('the argument namespace is used as-is when there is no prefix', () => {
    expect(makeTitleKey({ title: 'Mammal', namespace: ns(1) }).namespace).toBe(1)
  })

  test('a title of only whitespace and _ becomes empty (the caller rejects it)', () => {
    expect(makeTitleKey({ title: '  __ ', namespace: ns(0) }).title).toBe('')
  })
})

describe('makeDisplayTitle', () => {
  test('the Main namespace has no prefix, and _ is restored to a space', () => {
    expect(makeDisplayTitle({ namespace: ns(0), title: title('Hono_usage_guide') })).toBe(
      'Hono usage guide',
    )
  })

  test('prepends the prefix when there is a namespace', () => {
    expect(makeDisplayTitle({ namespace: ns(1), title: title('Mammal') })).toBe('Talk:Mammal')
  })

  test("feeding makeTitleKey's output back in restores the original display (round trip)", () => {
    const key = makeTitleKey({ title: 'Talk:Cats Dogs', namespace: ns(0) })
    expect(makeDisplayTitle({ namespace: ns(key.namespace), title: title(key.title) })).toBe(
      'Talk:Cats Dogs',
    )
  })
})

describe('readNamespaceSupport', () => {
  test('a handled namespace is true', () => {
    expect(readNamespaceSupport({ namespace: ns(14) })).toBe(true)
  })

  test('a number that exists only as numbering with no entity is false', () => {
    expect(readNamespaceSupport({ namespace: ns(6) })).toBe(false)
  })
})
