import { useState } from 'hono/jsx'

import { useGetHello } from '@/app/hooks'

/** Client-side island: fetches the API through the generated SWR hook once the button is pressed. */
export default function Hello() {
  const [enabled, setEnabled] = useState(false)
  const { data } = useGetHello({ swr: { enabled } })
  return (
    <div class="flex flex-col gap-4">
      <button
        type="button"
        onClick={() => setEnabled(true)}
        class="rounded bg-orange-500 px-4 py-2 font-bold text-white"
      >
        Get Message
      </button>
      <h2 class="text-xl font-bold">{data?.message}</h2>
    </div>
  )
}
