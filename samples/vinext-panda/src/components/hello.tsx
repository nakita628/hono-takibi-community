'use client'

import { useState } from 'react'

import { client } from '@/lib'
import { css } from '@/styled-system/css'

export function Hello() {
  const [message, setMessage] = useState('')
  return (
    <div className={css({ display: 'flex', flexDirection: 'column', gap: '4' })}>
      <button
        type="button"
        onClick={async () => {
          const res = await client.hello.$get()
          if (res.ok) setMessage((await res.json()).message)
        }}
        className={css({
          borderRadius: 'md',
          background: 'orange.500',
          color: 'white',
          fontWeight: 'bold',
          paddingInline: '4',
          paddingBlock: '2',
          cursor: 'pointer',
        })}
      >
        Get Message
      </button>
      <h2 className={css({ fontSize: 'xl', fontWeight: 'bold' })}>{message}</h2>
    </div>
  )
}
