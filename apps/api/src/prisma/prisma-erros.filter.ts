import { ConflictException, type ArgumentsHost, type ExceptionFilter, Catch } from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import { Prisma } from '../generated/prisma/client';

/**
 * "Tradutor de erros do banco".
 * Quando o banco recusa um valor repetido numa coluna @unique (ex.: CPF ou e-mail já cadastrado),
 * o Prisma lança o erro P2002. Aqui ele vira uma resposta 409 com mensagem clara,
 * em vez de um "500 Internal Server Error".
 */
@Catch(Prisma.PrismaClientKnownRequestError)
export class PrismaErrosFilter extends BaseExceptionFilter implements ExceptionFilter {
  override catch(erro: Prisma.PrismaClientKnownRequestError, host: ArgumentsHost) {
    if (erro.code === 'P2002') {
      return super.catch(
        new ConflictException('Já existe um cadastro com esses dados (CPF ou e-mail repetido)'),
        host,
      );
    }
    return super.catch(erro, host);
  }
}
