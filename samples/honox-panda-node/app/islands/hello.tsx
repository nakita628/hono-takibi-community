import { useState } from 'hono/jsx'

import { client } from '@/app/lib'
import { css } from '@/app/styled-system/css'

/** Client-side island: calls the API through the generated, typed client. */
export default function Hello() {
  const [message, setMessage] = useState('')
  return (
    <div class={css({ display: 'flex', flexDirection: 'column', gap: '4' })}>
      <button
        type="button"
        onClick={async () => {
          const res = await client.hello.$get()
          if (res.ok) setMessage((await res.json()).message)
        }}
        class={css({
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
      <h2 class={css({ fontSize: 'xl', fontWeight: 'bold' })}>{message}</h2>
    </div>
  )
}
