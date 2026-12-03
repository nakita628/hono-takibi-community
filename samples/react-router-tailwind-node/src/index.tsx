import { reactRenderer } from '@hono/react-renderer'

import { app } from '@/api'

app.get(
  '*',
  reactRenderer(({ children }) => (
    <html lang="ja">
      <head>
        <meta charSet="utf-8" />
        <meta content="width=device-width, initial-scale=1" name="viewport" />
        <title>Hono🔥 React Router</title>
        <link
          href={import.meta.env.PROD ? '/static/style.css' : '/src/style.css'}
          rel="stylesheet"
        />
        <script type="module" src={import.meta.env.PROD ? '/static/main.js' : '/src/main.tsx'} />
      </head>
      <body>{children}</body>
    </html>
  )),
  (c) => c.render(<div id="root" />),
)

export default app
