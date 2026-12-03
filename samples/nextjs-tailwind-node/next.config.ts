import path from 'node:path'

import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  // .next/standalone: server.js plus only the node_modules it needs (the Docker image runs this).
  output: 'standalone',
  // The workspace root, so dependencies hoisted by pnpm are traced too.
  outputFileTracingRoot: path.join(import.meta.dirname, '../..'),
}

export default nextConfig
