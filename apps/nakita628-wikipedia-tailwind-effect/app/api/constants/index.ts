/**
 * Mapping of namespace numbers to prefixes. Even = subject, odd = its Talk (talk = ns + 1).
 * Like MediaWiki, the Main namespace (0) has no prefix.
 */
export const NAMESPACE_PREFIXES = [
  { namespace: 0, prefix: '' },
  { namespace: 1, prefix: 'Talk' },
  { namespace: 2, prefix: 'User' },
  { namespace: 3, prefix: 'User talk' },
  { namespace: 4, prefix: 'Wikipedia' },
  { namespace: 5, prefix: 'Wikipedia talk' },
  { namespace: 10, prefix: 'Template' },
  { namespace: 11, prefix: 'Template talk' },
  { namespace: 14, prefix: 'Category' },
  { namespace: 15, prefix: 'Category talk' },
] as const

// Every pattern here must run in linear time: a body is up to 200,000 characters and is parsed on
// every read. So no two adjacent quantifiers may match the same character (`\s*(.+?)\s*` backtracks
// cubically on a line of spaces), and a class that scans up to a closing bracket also stops at the
// next opening one, so an unclosed `[` cannot make every later `[` rescan the rest of the line.

/**
 * Scan pattern for inline elements. Left to right: internal link `[[…]]`, external link `[https://… label]`,
 * bold `'''…'''`, italic `''…''`. Bold must precede italic or `'''` splits into `''` + `'`.
 */
export const INLINE_PATTERN =
  /\[\[([^[\]]+)\]\]|\[(https?:\/\/[^\s[\]]+)(?:[ \t]([^[\]]*))?\]|'''([^']+)'''|''([^']+)''/gu

/** Heading line `== heading ==` (`=` is 2–4 = h2–h4). */
export const HEADING_PATTERN = /^(={2,4})(.+?)\1$/u

/** Redirect line `#redirect [[Page]]` / `#REDIRECT [[Page]]`. */
export const REDIRECT_PATTERN = /^#\s*REDIRECT\s*\[\[([^[\]]+)\]\]/iu

/** Category link `[[Category:Name]]` / `[[Category:Name|sort key]]`; the body drops it, the page lists it. */
export const CATEGORY_PATTERN = /\[\[Category\s*:([^[\]|]+)(?:\|[^[\]]*)?\]\]/giu
