/**
 * Build the reading URL for a page title.
 *
 * Titles are shown with spaces but addressed with underscores, the way MediaWiki does it, so
 * `Cloudflare Workers` and `Cloudflare_Workers` are the same page and only the second appears in
 * a URL. Encoding happens after the swap, so a title that really contains `_` is not confused
 * with a space.
 *
 * @param displayTitle - the title as it is shown, with spaces
 * @param suffix - an optional sub-path such as `/history`
 * @returns the `/wiki/...` path
 */
export function makeWikiPath(displayTitle: string, suffix = '') {
  return `/wiki/${encodeURIComponent(displayTitle.replaceAll(' ', '_'))}${suffix}`
}
