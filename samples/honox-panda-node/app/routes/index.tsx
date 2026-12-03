import { createRoute } from 'honox/factory'

import Hello from '@/app/islands/hello'
import { css } from '@/app/styled-system/css'

export default createRoute((c) => {
  return c.render(
    <div class={css({ display: 'flex', flexDirection: 'column', gap: '4', padding: '8' })}>
      <h1
        class={css({
          fontSize: '2xl',
          fontWeight: 'bold',
          color: 'orange.500',
          textDecoration: 'underline',
        })}
      >
        Hono🔥 HonoX
      </h1>
      <Hello />
    </div>,
    { title: 'honox-panda-node' },
  )
})
