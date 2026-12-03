# API do PulseFit (NestJS). Construída a partir da RAIZ do projeto (monorepo):
#   docker compose build api
FROM node:26-alpine
RUN npm install -g pnpm@12.23.0
WORKDIR /app

# 1. Só os "manifestos" primeiro: se eles não mudarem, o Docker reaproveita o pnpm install
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY apps/api/package.json apps/api/prisma.config.ts apps/api/
# o pnpm install já gera o cliente do Prisma (postinstall) e, para isso, precisa do schema
COPY apps/api/prisma/schema.prisma apps/api/prisma/
COPY packages/contracts/package.json packages/contracts/
COPY packages/domain/package.json packages/domain/
RUN pnpm install --frozen-lockfile --filter @pulsefit/api...

# 2. O código, o cliente do Prisma e a compilação
COPY packages packages
COPY apps/api apps/api
RUN pnpm --filter @pulsefit/api build

WORKDIR /app/apps/api
EXPOSE 3000
# Ao ligar: atualiza o banco (migrations), põe os dados de exemplo (o seed não duplica) e sobe a API
CMD ["sh", "-c", "pnpm exec prisma migrate deploy && pnpm exec tsx prisma/seed.ts && node dist/main.js"]
