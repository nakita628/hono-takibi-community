import * as stylex from '@stylexjs/stylex'
import { createFileRoute } from '@tanstack/react-router'

import { useHello } from '@/hooks'

export const Route = createFileRoute('/')({
  component: RouteComponent,
})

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

function RouteComponent() {
  const { data, refetch } = useHello()
  return (
    <div {...stylex.props(styles.root)}>
      <h1 {...stylex.props(styles.title)}>Hono🔥 React</h1>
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
