import { createRoute } from 'honox/factory'

import Hello from '@/app/islands/hello'

export default createRoute((c) => {
  return c.render(
    <div class="flex flex-col gap-4 p-8">
      <h1 class="text-2xl font-bold text-orange-500 underline">Hono🔥 HonoX</h1>
      <Hello />
    </div>,
    { title: 'honox-tailwind-node' },
  )
})
