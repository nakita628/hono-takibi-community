# syntax=docker/dockerfile:1
#
# tanstack-router-panda-node on Node.js. Build context = repository root (pnpm-lock.yaml and
# pnpm-workspace.yaml live there):
#
#   pnpm --filter tanstack-router-panda-node docker:build
#   pnpm --filter tanstack-router-panda-node docker:start

# ---------------------------------------------------------------------------
# deps: install this app's dependencies only. Manifests are copied before the source, so a
# source-only change reuses this layer; the pnpm store is a cache mount, so it never ends up in
# an image layer.
# ---------------------------------------------------------------------------
# Base images are pinned by tag AND digest; Dependabot (.github/dependabot.yml) bumps both.
FROM node:26.13.1-trixie-slim@sha256:abe7e5a82b61a8ef67b315b85497c9e65173387ccf2f4a029248184b8e020be5 AS deps
ARG PNPM_VERSION=11.29.0
ENV CI=true
RUN npm install --global --no-fund --no-audit --no-update-notifier "pnpm@${PNPM_VERSION}"
WORKDIR /repo
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
# `prepare` (panda codegen) runs during install and reads panda.config.ts.
COPY samples/tanstack-router-panda-node/package.json samples/tanstack-router-panda-node/panda.config.ts samples/tanstack-router-panda-node/
RUN --mount=type=cache,id=pnpm-store,target=/pnpm-store,sharing=locked \
    pnpm install --frozen-lockfile --store-dir /pnpm-store --filter tanstack-router-panda-node

# ---------------------------------------------------------------------------
# build: client files (dist/static) + one bundled server (dist/index.js, every dependency inlined)
# ---------------------------------------------------------------------------
FROM deps AS build
COPY samples/tanstack-router-panda-node samples/tanstack-router-panda-node/
RUN pnpm --filter tanstack-router-panda-node build

# ---------------------------------------------------------------------------
# runtime: distroless Node.js - no shell, no package manager, non-root. The server is bundled,
# so only dist is copied (no node_modules).
# ---------------------------------------------------------------------------
FROM gcr.io/distroless/nodejs24-debian13:nonroot@sha256:8beef58914f2d015cc01f24e8b004761363b7613163049cb7b751eb475cfe5a7 AS runtime
ENV NODE_ENV=production
WORKDIR /app

# Files stay owned by root: the runtime user can read them but not change them.
COPY --from=build /repo/samples/tanstack-router-panda-node/dist ./dist

# Numeric UID/GID (distroless `nonroot`) so Kubernetes `runAsNonRoot` can verify it.
USER 65532:65532
EXPOSE 3000

# No curl in distroless: probe the API with Node itself.
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --start-interval=1s --retries=3 \
    CMD ["/nodejs/bin/node", "-e", "fetch('http://127.0.0.1:3000/api/hello').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]

# These change on every build, so they come last and do not bust the cache above.
ARG GIT_REVISION=unknown
ARG BUILD_DATE=unknown
LABEL org.opencontainers.image.title="tanstack-router-panda-node" \
      org.opencontainers.image.revision="${GIT_REVISION}" \
      org.opencontainers.image.created="${BUILD_DATE}"

# Exec form: the image's ENTRYPOINT is node itself (no shell in between), so SIGTERM from
# `docker stop` reaches the server, which drains in-flight requests before exiting.
CMD ["dist/index.js"]
