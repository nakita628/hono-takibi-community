'use client'

import { useState } from 'react'

import { client } from '@/lib'

export function Hello() {
  const [message, setMessage] = useState('')
  return (
    <div className="flex flex-col gap-4">
      <button
        type="button"
        onClick={async () => {
          const res = await client.hello.$get()
          if (res.ok) setMessage((await res.json()).message)
        }}
        className="rounded bg-orange-500 px-4 py-2 font-bold text-white"
      >
        Get Message
      </button>
      <h2 className="text-xl font-bold">{message}</h2>
    </div>
  )
}
