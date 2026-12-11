# Pink Sheet API only. The web is a static Vite build deployed separately (Vercel, see vercel.json and middleware.ts).
# Build:  docker compose up -d --build      Health: GET /api/health
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY server ./server
RUN npx tsc -p server/tsconfig.build.json

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
# sharp ships prebuilt musl binaries, so the runtime image needs no build tools
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /app/dist ./dist
# the SQLite file and the logo cache live on the data volume, the only writable path; the process runs as the unprivileged node user
ENV PORT=8790 DB_PATH=/app/data/pinksheet.db
RUN mkdir -p /app/data && chown node:node /app/data
VOLUME ["/app/data"]
USER node
EXPOSE 8790
HEALTHCHECK --interval=30s --timeout=5s --start-period=180s CMD wget -qO- http://127.0.0.1:8790/api/health >/dev/null || exit 1
CMD ["node", "dist/index.js"]
