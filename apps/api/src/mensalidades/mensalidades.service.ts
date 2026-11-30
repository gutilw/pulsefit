import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { calcularMensalidade, hojeEmBrasilia } from '@pulsefit/domain';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class MensalidadesService {
  constructor(private readonly prisma: PrismaService) {}

  async pagar(usuarioId: string, mensalidadeId: string) {
    // 1. A mensalidade, que precisa ser DESTE aluno (traz junto a assinatura e o plano)
    const mensalidade = await this.prisma.mensalidade.findFirst({
      where: { id: mensalidadeId, assinatura: { aluno: { usuarioId } } },
      include: { assinatura: { include: { plano: true } } },
    });
    if (!mensalidade) throw new NotFoundException('Mensalidade não encontrada');

    // 2. Só dá para pagar o que está em aberto
    if (mensalidade.status !== 'ABERTA') {
      throw new ConflictException('Esta mensalidade não está em aberto');
    }

    // 3. Assinatura cancelada não recebe pagamento
    if (mensalidade.assinatura.status === 'CANCELADA') {
      throw new ConflictException('A assinatura foi cancelada');
    }

    // 4. A conta, com a sua calculadora
    //    (a taxa de matrícula não tem desconto de plano: conta como plano de 1 mês)
    const conta = calcularMensalidade({
      valorOriginalCentavos: mensalidade.valorOriginalCentavos,
      duracaoMeses: mensalidade.taxaMatricula
        ? 1
        : (mensalidade.assinatura.plano.duracaoMeses as 1 | 6 | 12),
      formaPagamento: mensalidade.assinatura.formaPagamento,
      vencimento: mensalidade.vencimento.toISOString().slice(0, 10), // data → "AAAA-MM-DD"
      dataPagamento: hojeEmBrasilia(),
    });

    // 5. Tudo ou nada: grava o pagamento e ativa a assinatura
    return this.prisma.$transaction(async (tx) => {
      // Só grava se AINDA estiver aberta (protege contra 2 cliques ao mesmo tempo)
      const { count } = await tx.mensalidade.updateMany({
        where: { id: mensalidade.id, status: 'ABERTA' },
        data: {
          status: 'PAGA',
          pagoEm: new Date(),
          descontoCentavos: conta.descontoCentavos,
          multaCentavos: conta.multaCentavos,
          jurosCentavos: conta.jurosCentavos,
          valorPagoCentavos: conta.totalCentavos,
        },
      });
      if (count === 0) throw new ConflictException('Esta mensalidade não está em aberto');

      // Pagou → a assinatura (pendente ou suspensa) fica ATIVA
      await tx.assinatura.updateMany({
        where: { id: mensalidade.assinaturaId, status: { in: ['PENDENTE', 'SUSPENSA'] } },
        data: { status: 'ATIVA' },
      });

      return tx.mensalidade.findUniqueOrThrow({ where: { id: mensalidade.id } });
    });
  }
}
