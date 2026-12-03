# syntax=docker/dockerfile:1
#
# nextjs-panda-node on Node.js. Build context = repository root (pnpm-lock.yaml and
# pnpm-workspace.yaml live there):
#
#   pnpm --filter nextjs-panda-node docker:build
#   pnpm --filter nextjs-panda-node docker:start

# ---------------------------------------------------------------------------
# deps: install this app's dependencies only. Manifests are copied before the source, so a
# source-only change reuses this layer; the pnpm store is a cache mount, so it never ends up in
# an image layer.
# ---------------------------------------------------------------------------
# Base images are pinned by tag AND digest; Dependabot (.github/dependabot.yml) bumps both.
FROM node:26.13.1-trixie-slim@sha256:abe7e5a82b61a8ef67b315b85497c9e65173387ccf2f4a029248184b8e020be5 AS deps
ARG PNPM_VERSION=11.29.0
ENV CI=true \
    NEXT_TELEMETRY_DISABLED=1
RUN npm install --global --no-fund --no-audit --no-update-notifier "pnpm@${PNPM_VERSION}"
WORKDIR /repo
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
# `prepare` (panda codegen) runs during install and reads panda.config.ts.
COPY samples/nextjs-panda-node/package.json samples/nextjs-panda-node/panda.config.ts samples/nextjs-panda-node/
RUN --mount=type=cache,id=pnpm-store,target=/pnpm-store,sharing=locked \
    pnpm install --frozen-lockfile --store-dir /pnpm-store --filter nextjs-panda-node

# ---------------------------------------------------------------------------
# build: next build -> .next/standalone (server.js + only the node_modules it imports) and
# .next/static (client files)
# ---------------------------------------------------------------------------
FROM deps AS build
COPY samples/nextjs-panda-node samples/nextjs-panda-node/
RUN pnpm --filter nextjs-panda-node build

# ---------------------------------------------------------------------------
# runtime: distroless Node.js - no shell, no package manager, no pnpm, non-root.
# ---------------------------------------------------------------------------
FROM gcr.io/distroless/nodejs24-debian13:nonroot@sha256:8beef58914f2d015cc01f24e8b004761363b7613163049cb7b751eb475cfe5a7 AS runtime
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    HOSTNAME=0.0.0.0 \
    PORT=8787

# The standalone tree mirrors the workspace, so server.js sits at samples/nextjs-panda-node/server.js.
# Files stay owned by root: the runtime user can read them but not change them.
COPY --from=build /repo/samples/nextjs-panda-node/.next/standalone /app
COPY --from=build /repo/samples/nextjs-panda-node/.next/static /app/samples/nextjs-panda-node/.next/static
WORKDIR /app/samples/nextjs-panda-node

# Numeric UID/GID (distroless `nonroot`) so Kubernetes `runAsNonRoot` can verify it.
USER 65532:65532
EXPOSE 8787

# No curl in distroless: probe the API with Node itself.
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --start-interval=1s --retries=3 \
    CMD ["/nodejs/bin/node", "-e", "fetch(`http://127.0.0.1:${process.env.PORT}/api/hello`).then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]

# These change on every build, so they come last and do not bust the cache above.
ARG GIT_REVISION=unknown
ARG BUILD_DATE=unknown
LABEL org.opencontainers.image.title="nextjs-panda-node" \
      org.opencontainers.image.revision="${GIT_REVISION}" \
      org.opencontainers.image.created="${BUILD_DATE}"

# Exec form: the image's ENTRYPOINT is node itself (no shell in between), so SIGTERM from
# `docker stop` reaches the server, which drains in-flight requests before exiting.
CMD ["server.js"]
