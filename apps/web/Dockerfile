# Site do PulseFit (PWA). Duas etapas: o Node monta os arquivos, o Nginx serve.
#   docker compose build web

# ── Etapa 1: montar (vite build) ──
FROM node:26-alpine AS montagem
RUN npm install -g pnpm@12.23.0
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY apps/web/package.json apps/web/
COPY packages/contracts/package.json packages/contracts/
COPY packages/domain/package.json packages/domain/
RUN pnpm install --frozen-lockfile --filter @pulsefit/web...
COPY packages packages
COPY apps/web apps/web
RUN pnpm --filter @pulsefit/web build

# ── Etapa 2: servir (só os arquivos prontos; a imagem final nem tem Node) ──
FROM nginx:1.29-alpine
COPY apps/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=montagem /app/apps/web/dist /usr/share/nginx/html
EXPOSE 80
