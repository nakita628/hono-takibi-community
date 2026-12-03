import { Hello } from '@/components/hello'

export default function Page() {
  return (
    <div className="flex flex-col gap-4 p-8">
      <h1 className="text-2xl font-bold text-orange-500 underline">Hono🔥 Next.js</h1>
      <Hello />
    </div>
  )
}
