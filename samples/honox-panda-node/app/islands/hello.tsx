import { useState } from 'hono/jsx'

import { useGetHello } from '@/app/hooks'
import { css } from '@/app/styled-system/css'

/** Client-side island: fetches the API through the generated SWR hook once the button is pressed. */
export default function Hello() {
  const [enabled, setEnabled] = useState(false)
  const { data } = useGetHello({ swr: { enabled } })
  return (
    <div class={css({ display: 'flex', flexDirection: 'column', gap: '4' })}>
      <button
        type="button"
        onClick={() => setEnabled(true)}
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
      <h2 class={css({ fontSize: 'xl', fontWeight: 'bold' })}>{data?.message}</h2>
    </div>
  )
}
