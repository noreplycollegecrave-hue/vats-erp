FROM node:22-alpine AS base
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN corepack enable

FROM base AS builder
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/worker/package.json apps/worker/
COPY packages/config/package.json packages/config/
COPY packages/contracts/package.json packages/contracts/
COPY packages/database/package.json packages/database/
COPY packages/logger/package.json packages/logger/
COPY packages/typescript-config/package.json packages/typescript-config/
RUN pnpm install --frozen-lockfile
COPY packages ./packages
COPY apps/worker ./apps/worker
RUN pnpm --filter @vats/config build && \
    pnpm --filter @vats/contracts build && \
    pnpm --filter @vats/logger build && \
    pnpm --filter @vats/database build && \
    pnpm --filter @vats/worker build

FROM base AS runner
WORKDIR /app
ENV NODE_ENV=production
RUN addgroup -S vats && adduser -S vats -G vats
COPY --from=builder --chown=vats:vats /app/node_modules ./node_modules
COPY --from=builder --chown=vats:vats /app/packages ./packages
COPY --from=builder --chown=vats:vats /app/apps/worker ./apps/worker
COPY --from=builder --chown=vats:vats /app/package.json ./package.json
USER vats
CMD ["node", "apps/worker/dist/worker.js"]
