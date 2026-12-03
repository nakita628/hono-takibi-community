// Next.js loads global CSS only through an import in the root layout.
import '@/style.css'

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ja">
      <head>
        <title>Hono🔥 Next.js</title>
      </head>
      <body>{children}</body>
    </html>
  )
}
