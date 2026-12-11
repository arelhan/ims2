FROM node:20-alpine AS builder

WORKDIR /app

RUN apk add --no-cache openssl

COPY package*.json ./
COPY prisma ./prisma

RUN npm ci

RUN npx prisma generate

COPY . .

RUN npm run build

# Drop dev-only packages (TypeScript, test tools...) from the runtime image.
# The Prisma CLI is a regular dependency because the container runs
# `prisma migrate deploy` on start.
RUN npm prune --omit=dev

# --- Production image ---
FROM node:20-alpine

WORKDIR /app

RUN apk add --no-cache openssl

COPY --from=builder /app/dist ./dist
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/prisma ./prisma
COPY package*.json ./

EXPOSE 4000

CMD ["sh", "-c", "mkdir -p /data/db && ./node_modules/.bin/prisma migrate deploy && exec node dist/index.js"]
