import { jsxRenderer, useRequestContext } from 'hono/jsx-renderer'

import SignOutButton from '@/app/islands/sign-out-button'

export default jsxRenderer(({ children, title }) => {
  const session = useRequestContext().var.session
  return (
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <title>{title === undefined ? 'Wikipedia' : `${title} — Wikipedia`}</title>
        <link
          href={import.meta.env.PROD ? '/static/style.css' : '/app/style.css'}
          rel="stylesheet"
        />
        <script
          type="module"
          src={import.meta.env.PROD ? '/static/client.js' : '/app/client.ts'}
          async
        />
      </head>
      <body class="bg-white text-wiki-text">
        <header class="border-b border-wiki-border">
          <div class="mx-auto flex max-w-6xl items-center gap-6 px-4 py-2">
            <a class="font-serif text-xl" href="/">
              Wikipedia
            </a>
            <nav class="flex gap-4 text-sm">
              <a class="text-wiki-link" href="/">
                All pages
              </a>
              <a class="text-wiki-link" href="/wiki/Main_Page">
                Main page
              </a>
            </nav>
            <form action="/go" method="get" class="ml-auto flex gap-1">
              <input
                type="text"
                name="title"
                required
                placeholder="Go to or create a page"
                class="w-64 rounded-sm border border-wiki-border px-2 py-1 text-sm"
              />
              <button
                type="submit"
                class="rounded-sm border border-wiki-border bg-wiki-surface px-3 py-1 text-sm"
              >
                Go
              </button>
            </form>
            <div class="flex items-center gap-3 text-sm">
              {session === null ? (
                <a class="text-wiki-link" href="/login">
                  Sign in
                </a>
              ) : (
                <>
                  <span>{session.user.name}</span>
                  <SignOutButton />
                </>
              )}
            </div>
          </div>
        </header>
        <main class="mx-auto max-w-6xl px-4 py-6">{children}</main>
      </body>
    </html>
  )
})
