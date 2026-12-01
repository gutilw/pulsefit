import {
  Injectable,
  Logger,
  NotFoundException,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import type { Lotacao } from '@pulsefit/contracts';
import Redis from 'ioredis';
import { concat, defer, filter, from, Subject, type Observable } from 'rxjs';
import { PrismaService } from '../prisma/prisma.service';

const CANAL = 'pulsefit:lotacao';

/**
 * LOTAÇÃO EM TEMPO REAL.
 *
 * - contar(): quantas pessoas estão dentro da unidade agora (check-ins sem saída).
 * - avisarMudanca(): chamado depois de cada entrada/saída; avisa todas as telas abertas.
 * - acompanhar(): o "canal" que a tela da recepção escuta (vira SSE no controller).
 *
 * Com várias cópias da API rodando, o aviso passa pelo Redis (pub/sub): a cópia que registrou
 * o check-in publica, e TODAS as cópias recebem e repassam para as suas telas.
 * Nos testes (DESATIVAR_JOBS=1) não há Redis: o aviso fica só na memória.
 */
@Injectable()
export class LotacaoService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(LotacaoService.name);
  private readonly mudancas = new Subject<Lotacao>();
  private publicador?: Redis;
  private assinante?: Redis;

  constructor(private readonly prisma: PrismaService) {}

  onModuleInit() {
    if (process.env.DESATIVAR_JOBS === '1') return;
    const url = process.env.REDIS_URL ?? 'redis://localhost:6379';
    this.publicador = new Redis(url);
    this.assinante = new Redis(url);
    void this.assinante.subscribe(CANAL);
    this.assinante.on('message', (_canal, mensagem) => {
      this.mudancas.next(JSON.parse(mensagem) as Lotacao);
    });
    this.logger.log('Lotação em tempo real ligada ao Redis (pub/sub)');
  }

  async onModuleDestroy() {
    this.mudancas.complete();
    await Promise.all([this.publicador?.quit(), this.assinante?.quit()]);
  }

  async contar(unidadeId: string): Promise<Lotacao> {
    const unidade = await this.prisma.unidade.findUnique({ where: { id: unidadeId } });
    if (!unidade) throw new NotFoundException('Unidade não encontrada');
    const lotacao = await this.prisma.checkin.count({ where: { unidadeId, saida: null } });
    return { unidadeId, lotacao, capacidadeMaxima: unidade.capacidadeMaxima };
  }

  /** Chame depois de qualquer entrada ou saída */
  async avisarMudanca(unidadeId: string): Promise<Lotacao> {
    const atual = await this.contar(unidadeId);
    if (this.publicador) {
      await this.publicador.publish(CANAL, JSON.stringify(atual)); // chega a todas as cópias
    } else {
      this.mudancas.next(atual); // sem Redis (testes): só nesta cópia
    }
    return atual;
  }

  /** Primeiro o número de agora; depois, cada mudança daquela unidade */
  acompanhar(unidadeId: string): Observable<Lotacao> {
    return concat(
      defer(() => from(this.contar(unidadeId))),
      this.mudancas.pipe(filter((l) => l.unidadeId === unidadeId)),
    );
  }
}
