import { jsxRenderer } from 'hono/jsx-renderer'

export default jsxRenderer(({ children, title }) => {
  return (
    <html lang="ja">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <title>{title}</title>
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
      <body>{children}</body>
    </html>
  )
})
