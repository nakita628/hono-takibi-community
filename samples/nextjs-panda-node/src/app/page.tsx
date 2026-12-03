import { Hello } from '@/components/hello'
import { css } from '@/styled-system/css'

export default function Page() {
  return (
    <div className={css({ display: 'flex', flexDirection: 'column', gap: '4', padding: '8' })}>
      <h1
        className={css({
          fontSize: '2xl',
          fontWeight: 'bold',
          color: 'orange.500',
          textDecoration: 'underline',
        })}
      >
        Hono🔥 Next.js
      </h1>
      <Hello />
    </div>
  )
}
