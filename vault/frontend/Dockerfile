# Stage 1: build the static site. VITE_* values are baked in at build time (compose passes them as build args).
FROM docker.io/library/node:20-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci --no-audit --no-fund
COPY . .
ARG VITE_API_URL=/api
ARG VITE_GOOGLE_CLIENT_ID=
ENV VITE_API_URL=$VITE_API_URL VITE_GOOGLE_CLIENT_ID=$VITE_GOOGLE_CLIENT_ID
RUN npm run build

# Stage 2: serve the files. No Node, no Vite, no dev server in the image that faces the internet.
FROM docker.io/library/caddy:2-alpine
COPY Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/dist /srv
# Run as an ordinary user. XDG dirs point at tmpfs mounts (see compose) so the image can be read-only.
RUN addgroup -S web && adduser -S -G web -u 10001 web
USER web
ENV XDG_DATA_HOME=/tmp/caddy-data XDG_CONFIG_HOME=/tmp/caddy-config
EXPOSE 3000
