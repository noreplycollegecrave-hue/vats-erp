FROM node:22-alpine AS base
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN corepack enable

FROM base AS builder
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/config/package.json packages/config/
COPY packages/contracts/package.json packages/contracts/
COPY packages/database/package.json packages/database/
COPY packages/typescript-config/package.json packages/typescript-config/
RUN pnpm install --frozen-lockfile
COPY packages/config ./packages/config
COPY packages/contracts ./packages/contracts
COPY packages/database ./packages/database
COPY packages/typescript-config ./packages/typescript-config
RUN pnpm --filter @vats/config build && \
    pnpm --filter @vats/contracts build && \
    pnpm --filter @vats/database build

FROM base AS runner
WORKDIR /app
ENV NODE_ENV=production
RUN addgroup -S vats && adduser -S vats -G vats
COPY --from=builder --chown=vats:vats /app/node_modules ./node_modules
COPY --from=builder --chown=vats:vats /app/packages ./packages
COPY --from=builder --chown=vats:vats /app/package.json ./package.json
USER vats
CMD ["node", "packages/database/dist/scripts/migrate.js"]
