# Two stages: one that has the tools to build the site, and the one that runs.
#
# Nothing secret is needed to build. The shop's API key, its tenant, its two
# web addresses (SITES) and the webhook secret are read by server.mjs when
# the container starts (deploy.sh passes them with --env-file), and
# .dockerignore keeps every .env file out of the image.
FROM node:22-alpine AS build

WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .
RUN npm run build && npm test

# ---------------------------------------------------------------------------
FROM node:22-alpine

ENV NODE_ENV=production
ENV PORT=3000

WORKDIR /app

# The server needs no node_modules: React and the app are bundled into
# dist/server, and the server's own modules are plain Node. It needs the
# built site, server.mjs, server/ and the modules it shares with the app.
COPY --from=build /app/dist ./dist
COPY server.mjs ./server.mjs
COPY server ./server
COPY src/shared ./src/shared
COPY package.json ./package.json

# Not root: nothing here writes to the filesystem or binds a low port.
USER node

EXPOSE 3000

# /healthz answers from the process alone, so a shop whose API is having a
# slow minute is not restarted for it.
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "server.mjs"]
