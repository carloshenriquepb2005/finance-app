FROM node:24-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY backend/package.json backend/package.json
COPY mobile/package.json mobile/package.json
RUN npm ci --workspace backend --include-workspace-root

FROM deps AS builder
COPY backend backend
RUN DIRECT_URL=postgresql://build:build@localhost:5432/finora npm run db:generate -w backend
RUN npm run build -w backend

FROM node:24-alpine AS runner
ENV NODE_ENV=production
WORKDIR /app
RUN addgroup -S finora && adduser -S finora -G finora
COPY package.json package-lock.json ./
COPY backend/package.json backend/package.json
COPY mobile/package.json mobile/package.json
RUN npm ci --workspace backend --include-workspace-root --omit=dev && npm cache clean --force
COPY --from=builder --chown=finora:finora /app/backend/dist backend/dist
USER finora
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --retries=3 CMD node -e "fetch('http://127.0.0.1:3000/health').then(r=>{if(!r.ok)process.exit(1)}).catch(()=>process.exit(1))"
CMD ["node", "backend/dist/main.js"]
