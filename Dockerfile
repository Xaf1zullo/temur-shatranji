FROM node:24-alpine AS builder
WORKDIR /app

COPY package.json ./
COPY engine/package.json ./engine/
COPY server/package.json ./server/
COPY web/package.json ./web/
COPY bot/package.json ./bot/

RUN npm install --no-audit --no-fund

COPY engine ./engine
COPY server ./server
COPY web ./web
COPY bot ./bot

RUN npm run build

FROM node:24-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production

COPY --from=builder /app/package.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/engine/package.json ./engine/package.json
COPY --from=builder /app/engine/dist ./engine/dist
COPY --from=builder /app/server/package.json ./server/package.json
COPY --from=builder /app/server/dist ./server/dist
COPY --from=builder /app/bot/package.json ./bot/package.json
COPY --from=builder /app/bot/dist ./bot/dist
COPY --from=builder /app/web/dist ./web/dist

RUN mkdir -p /app/data
EXPOSE 3001
CMD ["node", "server/dist/index.js"]

FROM nginx:1.27-alpine AS web
COPY --from=builder /app/web/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
