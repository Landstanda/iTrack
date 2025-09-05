FROM node:20-alpine AS base
WORKDIR /app

FROM base AS deps
COPY package*.json ./
RUN npm ci

FROM deps AS build
COPY . .
RUN npm run build

FROM base AS runner
ENV NODE_ENV=production
ENV PORT=8080
ENV HOST=0.0.0.0
ENV FLY_IMAGE_VOLUME_PATH=/app/images
COPY --from=deps /app/node_modules ./node_modules
COPY --from=build /app/.next ./.next
COPY package*.json ./
EXPOSE 8080
CMD ["npm","start","--","-p","8080","-H","0.0.0.0"]