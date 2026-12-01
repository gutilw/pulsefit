import {
  BadRequestException,
  Catch,
  ConflictException,
  type ArgumentsHost,
  type ExceptionFilter,
  type HttpException,
} from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import { Prisma } from '../generated/prisma/client';

/**
 * Mensagens para as regras que escrevemos À MÃO nas migrations (EXCLUDE e CHECK).
 * A chave é o nome da regra no banco.
 */
const REGRAS_DO_BANCO: Record<string, () => HttpException> = {
  Aula_sala_sem_conflito: () => new ConflictException('A sala já tem uma aula nesse horário'),
  Aula_instrutor_sem_conflito: () =>
    new ConflictException('O instrutor já tem uma aula nesse horário'),
  Aula_fim_depois_do_inicio: () =>
    new BadRequestException('A aula precisa terminar depois de começar'),
  Aula_vagas_validas: () => new ConflictException('A aula não tem vagas suficientes'),
  Reserva_uma_ativa_por_aluno_na_aula: () =>
    new ConflictException('Você já tem uma reserva ativa nesta aula'),
  Checkin_um_aberto_por_aluno: () =>
    new ConflictException('O aluno já fez check-in e ainda não saiu'),
};

/** Com o adapter do Postgres, o erro original vem em meta.driverAdapterError.cause */
function erroOriginalDoPostgres(erro: Prisma.PrismaClientKnownRequestError) {
  const causa = (erro.meta?.driverAdapterError as { cause?: Record<string, unknown> } | undefined)
    ?.cause;
  const mensagem = String(causa?.originalMessage ?? '');
  return {
    codigo: String(causa?.originalCode ?? ''),
    regra: /constraint "([^"]+)"/.exec(mensagem)?.[1],
  };
}

/**
 * "Tradutor de erros do banco": transforma recusas do banco em respostas claras,
 * em vez de um "500 Internal Server Error".
 *
 * - P2002: valor repetido numa coluna @unique (ex.: CPF ou e-mail já cadastrado) → 409
 * - Postgres 23P01 (EXCLUDE) e 23514 (CHECK): as regras escritas à mão nas migrations,
 *   como "a sala já tem aula nesse horário" → 409 / 400 com mensagem específica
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

    const { codigo, regra } = erroOriginalDoPostgres(erro);
    if ((codigo === '23P01' || codigo === '23514') && regra && REGRAS_DO_BANCO[regra]) {
      return super.catch(REGRAS_DO_BANCO[regra](), host);
    }

    return super.catch(erro, host);
  }
}
