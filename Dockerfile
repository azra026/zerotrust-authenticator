FROM node:24-alpine AS build

WORKDIR /app
RUN corepack enable

COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY web/package.json ./web/package.json
RUN pnpm install --frozen-lockfile

COPY web ./web
RUN pnpm --filter authenticator-web build:node
RUN pnpm --filter authenticator-web deploy --legacy --prod /app/runtime

FROM node:24-alpine

WORKDIR /app
ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=3000

COPY --from=build /app/runtime ./
COPY --from=build /app/web/build ./build

RUN chown -R node:node /app
USER node

EXPOSE 3000
CMD ["node", "build"]
