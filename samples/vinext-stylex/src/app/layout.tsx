import styleHref from '@/style.css?url'

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ja">
      <head>
        <title>Hono🔥 Vinext</title>
        {/* `?url`: /src/style.css in dev, the hashed build file in production. */}
        <link href={styleHref} rel="stylesheet" />
      </head>
      <body>{children}</body>
    </html>
  )
}
