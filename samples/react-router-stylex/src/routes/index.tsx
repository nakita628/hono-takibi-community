import * as stylex from '@stylexjs/stylex'

import { useHello } from '@/hooks'

const styles = stylex.create({
  root: { display: 'flex', flexDirection: 'column', gap: '1rem', padding: '2rem' },
  title: {
    color: 'oklch(0.705 0.213 47.604)',
    fontSize: '1.5rem',
    fontWeight: 700,
    textDecorationLine: 'underline',
  },
  button: {
    backgroundColor: 'oklch(0.705 0.213 47.604)',
    border: 'none',
    borderRadius: '0.25rem',
    color: 'white',
    fontWeight: 700,
    paddingBlock: '0.5rem',
    paddingInline: '1rem',
  },
  message: { fontSize: '1.25rem', fontWeight: 700 },
})

export function Index() {
  const { data, refetch } = useHello()
  return (
    <div {...stylex.props(styles.root)}>
      <h1 {...stylex.props(styles.title)}>Hono🔥 React Router</h1>
      <button
        type="button"
        onClick={() => {
          void refetch()
        }}
        {...stylex.props(styles.button)}
      >
        Get Message
      </button>
      <h1 {...stylex.props(styles.message)}>{data?.message}</h1>
    </div>
  )
}
