import { randomUUID } from 'node:crypto';
import type { Perfil } from '@pulsefit/contracts';
import { TokenService } from '../src/auth/token.service';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { inject } from 'vitest';
import { AppModule } from '../src/app.module';
import { configurarApp } from '../src/configurar-app';
import { PrismaService } from '../src/prisma/prisma.service';

/** Sobe a API inteira apontando para o banco temporário de teste. */
export async function criarApp(): Promise<{ app: INestApplication; prisma: PrismaService }> {
  process.env.DATABASE_URL = inject('databaseUrl');
  process.env.JWT_SECRET ??= 'segredo-so-para-testes';
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication();
  configurarApp(app);
  await app.init();
  return { app, prisma: app.get(PrismaService) };
}

/** Apaga todos os dados das tabelas (a estrutura continua). Use antes de cada teste. */
export async function limparBanco(prisma: PrismaService) {
  await prisma.$executeRawUnsafe(
    'TRUNCATE TABLE "Unidade", "Usuario", "Plano", "Aluno", "Sessao", "Assinatura", "Mensalidade", "ConfigValor", "Modalidade", "Sala", "Instrutor", "Aula", "Reserva", "Checkin", "Exercicio", "FichaTreino", "FichaVersao", "ItemFicha", "ExecucaoTreino", "SerieExecutada", "InscricaoPush", "Endereco", "HorarioFuncionamento" CASCADE',
  );
}

/**
 * Cria um usuário com o perfil pedido e devolve uma pulseira (token) dele.
 * Uso: const tokenAdmin = await tokenDe(app, 'ADMIN');
 *      request(...).post('/x').set('Authorization', `Bearer ${tokenAdmin}`)
 */
export async function tokenDe(app: INestApplication, perfil: Perfil): Promise<string> {
  const prisma = app.get(PrismaService);
  const usuario = await prisma.usuario.create({
    data: { email: `${perfil.toLowerCase()}-${randomUUID()}@teste.dev`, senhaHash: 'x', perfil },
  });
  return app.get(TokenService).gerarAccessToken(usuario);
}
