import path from 'node:path';
import { defineConfig } from 'prisma/config';

// Carrega o .env da raiz do projeto (no CI as variáveis já vêm do ambiente)
try {
  process.loadEnvFile(path.resolve(process.cwd(), '../../.env'));
} catch {}

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations', seed: 'tsx prisma/seed.ts' },
  datasource: { url: process.env.DATABASE_URL ?? '' },
});
