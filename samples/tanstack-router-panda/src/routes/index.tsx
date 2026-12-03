import { createFileRoute } from '@tanstack/react-router'

import { useHello } from '@/hooks'
import { css } from '@/styled-system/css'

export const Route = createFileRoute('/')({
  component: RouteComponent,
})

function RouteComponent() {
  const { data, refetch } = useHello()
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
        Hono🔥 React
      </h1>
      <button
        type="button"
        onClick={() => {
          void refetch()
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
      <h1 className={css({ fontSize: 'xl', fontWeight: 'bold' })}>{data?.message}</h1>
    </div>
  )
}
