'use client'

import * as stylex from '@stylexjs/stylex'
import { useState } from 'react'

import { client } from '@/lib'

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

export function Hello() {
  const [message, setMessage] = useState('')
  return (
    <div {...stylex.props(styles.root)}>
      <button
        type="button"
        onClick={async () => {
          const res = await client.hello.$get()
          if (res.ok) setMessage((await res.json()).message)
        }}
        {...stylex.props(styles.button)}
      >
        Get Message
      </button>
      <h2 {...stylex.props(styles.message)}>{message}</h2>
    </div>
  )
}
