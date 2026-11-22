# syntax=docker/dockerfile:1.7
ARG NODE_VERSION=24.15.0

FROM node:${NODE_VERSION}-slim AS base
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH CI=true
RUN corepack enable
WORKDIR /app

FROM base AS build
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY scripts/ensure-deps.mjs scripts/
COPY apps/server/package.json apps/server/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile
COPY . .
RUN pnpm --filter @app/web build

FROM base AS server
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY scripts/ensure-deps.mjs scripts/
COPY apps/server/package.json apps/server/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
RUN --mount=type=cache,id=pnpm,target=/pnpm/store \
    pnpm install --frozen-lockfile --prod --filter "@app/server..."
COPY packages/shared/ packages/shared/
COPY apps/server/ apps/server/
COPY --from=build /app/apps/web/dist apps/web/dist

FROM node:${NODE_VERSION}-slim AS runtime
ENV NODE_ENV=production \
    PORT=3000 \
    TSX_DISABLE_CACHE=1
WORKDIR /app
COPY --from=server --chown=root:root /app /app
USER node
EXPOSE 3000
WORKDIR /app/apps/server
ENTRYPOINT ["node", "--import", "tsx"]
CMD ["src/main.ts"]
