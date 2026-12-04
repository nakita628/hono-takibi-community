import * as stylex from '@stylexjs/stylex'
import { useState } from 'hono/jsx'

import { useGetHello } from '@/app/hooks'

const styles = stylex.create({
  root: { display: 'flex', flexDirection: 'column', gap: '1rem' },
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

/** Client-side island: fetches the API through the generated SWR hook once the button is pressed. */
export default function Hello() {
  const [enabled, setEnabled] = useState(false)
  const { data } = useGetHello({ swr: { enabled } })
  return (
    <div {...stylex.props(styles.root)}>
      <button type="button" onClick={() => setEnabled(true)} {...stylex.props(styles.button)}>
        Get Message
      </button>
      <h2 {...stylex.props(styles.message)}>{data?.message}</h2>
    </div>
  )
}
