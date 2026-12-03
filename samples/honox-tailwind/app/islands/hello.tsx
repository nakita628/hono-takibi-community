import { useState } from 'hono/jsx'

import { client } from '@/app/lib'

/** Client-side island: calls the API through the generated, typed client. */
export default function Hello() {
  const [message, setMessage] = useState('')
  return (
    <div class="flex flex-col gap-4">
      <button
        type="button"
        onClick={async () => {
          const res = await client.hello.$get()
          if (res.ok) setMessage((await res.json()).message)
        }}
        class="rounded bg-orange-500 px-4 py-2 font-bold text-white"
      >
        Get Message
      </button>
      <h2 class="text-xl font-bold">{message}</h2>
    </div>
  )
}
