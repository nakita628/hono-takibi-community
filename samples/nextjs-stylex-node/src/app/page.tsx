import * as stylex from '@stylexjs/stylex'

import { Hello } from '@/components/hello'

const styles = stylex.create({
  root: { display: 'flex', flexDirection: 'column', gap: '1rem', padding: '2rem' },
  title: {
    color: 'oklch(0.705 0.213 47.604)',
    fontSize: '1.5rem',
    fontWeight: 700,
    textDecorationLine: 'underline',
  },
})

export default function Page() {
  return (
    <div {...stylex.props(styles.root)}>
      <h1 {...stylex.props(styles.title)}>Hono🔥 Next.js</h1>
      <Hello />
    </div>
  )
}
