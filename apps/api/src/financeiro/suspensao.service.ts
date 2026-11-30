import { Injectable, Logger } from '@nestjs/common';
import { dataLimiteParaSuspensao, hojeEmBrasilia } from '@pulsefit/domain';
import { PrismaService } from '../prisma/prisma.service';

/**
 * Suspensão por inadimplência (regra do desafio):
 * assinatura com mensalidade ABERTA vencida há MAIS DE 10 DIAS fica SUSPENSA.
 * Ela volta para ATIVA quando a mensalidade é paga (ver MensalidadesService).
 *
 * A data de corte vem da regra pura do domínio (dataLimiteParaSuspensao).
 */
@Injectable()
export class SuspensaoService {
  private readonly logger = new Logger(SuspensaoService.name);

  constructor(private readonly prisma: PrismaService) {}

  async suspenderInadimplentes(hoje: string = hojeEmBrasilia()): Promise<{ suspensas: number }> {
    const limite = new Date(dataLimiteParaSuspensao(hoje));

    const { count } = await this.prisma.assinatura.updateMany({
      where: {
        status: { in: ['ATIVA', 'PENDENTE'] },
        mensalidades: { some: { status: 'ABERTA', vencimento: { lt: limite } } },
      },
      data: { status: 'SUSPENSA' },
    });

    this.logger.log(`Suspensão por inadimplência (${hoje}): ${count} assinatura(s) suspensa(s)`);
    return { suspensas: count };
  }
}
