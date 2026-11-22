# syntax=docker/dockerfile:1.7
# One image for every role: APP_ROLE=api | worker | all, and `migrate` as the command for the
# migration Job. Multi-stage: full deps to build the SPA, prod-only deps in the runtime image.
ARG NODE_VERSION=24.15.0

FROM node:${NODE_VERSION}-slim AS base
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH CI=true
RUN corepack enable
WORKDIR /app

# --- Build the SPA (needs dev dependencies: Vite, Tailwind) ---------------------------------
FROM base AS build
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/server/package.json apps/server/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile
COPY . .
RUN pnpm --filter @app/web build

# --- Server with production dependencies only ------------------------------------------------
FROM base AS server
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY apps/server/package.json apps/server/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
RUN --mount=type=cache,id=pnpm,target=/pnpm/store \
    pnpm install --frozen-lockfile --prod --filter "@app/server..."
COPY packages/shared/ packages/shared/
COPY apps/server/ apps/server/
COPY --from=build /app/apps/web/dist apps/web/dist

# --- Runtime -----------------------------------------------------------------------------------
FROM node:${NODE_VERSION}-slim AS runtime
ENV NODE_ENV=production \
    PORT=3000 \
    # tsx transpiles the TypeScript sources at load time; no on-disk cache (read-only root fs).
    TSX_DISABLE_CACHE=1
WORKDIR /app
COPY --from=server --chown=root:root /app /app
# Unprivileged user from the official image; the app never needs to write to its own files.
USER node
EXPOSE 3000
WORKDIR /app/apps/server
# tsx as a loader, not its CLI: Node itself is PID 1 and receives SIGTERM directly, so graceful
# shutdown runs (the CLI would run the app as a child process behind a signal-relaying wrapper).
ENTRYPOINT ["node", "--import", "tsx"]
CMD ["src/main.ts"]
