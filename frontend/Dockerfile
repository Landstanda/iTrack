# Build stage
FROM node:20-alpine AS build
WORKDIR /app

# Install deps
COPY package*.json ./
RUN npm ci

# Copy source and build with production API endpoint baked in
COPY . .
# Bake production env for Vite at build-time
ENV VITE_API_URL=https://eye-talk.fly.dev
ENV VITE_PREFER_LOCAL=false
RUN npm run build

# Runtime: nginx serving static files with SPA fallback
FROM nginx:alpine AS runner
# Custom nginx config for SPA routing
COPY nginx.conf /etc/nginx/conf.d/default.conf
# Copy built assets
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
# nginx default CMD will start the server