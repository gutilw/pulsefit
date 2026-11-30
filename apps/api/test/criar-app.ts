import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { inject } from 'vitest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

/** Sobe a API inteira apontando para o banco temporário de teste. */
export async function criarApp(): Promise<{ app: INestApplication; prisma: PrismaService }> {
  process.env.DATABASE_URL = inject('databaseUrl');
  process.env.JWT_SECRET ??= 'segredo-so-para-testes';
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication();
  await app.init();
  return { app, prisma: app.get(PrismaService) };
}

/** Apaga todos os dados das tabelas (a estrutura continua). Use antes de cada teste. */
export async function limparBanco(prisma: PrismaService) {
  await prisma.$executeRawUnsafe('TRUNCATE TABLE "Unidade", "Usuario", "Plano" CASCADE');
}
