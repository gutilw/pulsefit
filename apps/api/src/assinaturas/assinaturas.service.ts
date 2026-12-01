import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { ContratarPlano } from '@pulsefit/contracts';
import { gerarCronograma, hojeEmBrasilia } from '@pulsefit/domain';
import { ConfigValoresService } from '../financeiro/config-valores.service';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class AssinaturasService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly configValores: ConfigValoresService,
  ) {}

  /**
   * A assinatura atual do aluno logado (a mais recente que não foi cancelada),
   * com o plano, a unidade e as mensalidades. Devolve null se ele não tiver nenhuma.
   */
  async minha(usuarioId: string) {
    return this.prisma.assinatura.findFirst({
      where: { aluno: { usuarioId }, status: { not: 'CANCELADA' } },
      orderBy: { criadoEm: 'desc' },
      include: {
        plano: {
          select: {
            id: true,
            nome: true,
            duracaoMeses: true,
            valorMensalCentavos: true,
            limiteAulasSemana: true,
          },
        },
        unidade: { select: { id: true, nome: true } },
        mensalidades: { orderBy: [{ vencimento: 'asc' }, { taxaMatricula: 'desc' }] },
      },
    });
  }

  async contratar(usuarioId: string, dados: ContratarPlano) {
    // 1. A ficha do aluno que está logado (procurando pelo id do USUÁRIO)
    const aluno = await this.prisma.aluno.findUnique({ where: { usuarioId } });
    if (!aluno) throw new NotFoundException('Cadastro de aluno não encontrado');

    // 2. O plano, que precisa estar ativo
    const plano = await this.prisma.plano.findFirst({ where: { id: dados.planoId, ativo: true } });
    if (!plano) throw new NotFoundException('Plano não encontrado');

    // 3. A unidade
    const unidade = await this.prisma.unidade.findUnique({ where: { id: dados.unidadeId } });
    if (!unidade) throw new NotFoundException('Unidade não encontrada');

    // 4. Já tem assinatura em andamento? (count = "quantas existem")
    const emAndamento = await this.prisma.assinatura.count({
      where: { alunoId: aluno.id, status: { in: ['PENDENTE', 'ATIVA', 'SUSPENSA'] } },
    });
    if (emAndamento > 0) throw new ConflictException('Você já tem uma assinatura em andamento');

    // 5. Primeira assinatura da vida? Então cobra a taxa de matrícula de hoje
    const primeira = (await this.prisma.assinatura.count({ where: { alunoId: aluno.id } })) === 0;
    const hoje = hojeEmBrasilia();
    const taxa = primeira ? await this.configValores.valorVigente('TAXA_MATRICULA', hoje) : null;

    // 6. O calendário de cobranças (a sua função da tarefa 15!)
    const cronograma = gerarCronograma({
      inicio: hoje,
      duracaoMeses: plano.duracaoMeses as 1 | 6 | 12,
      valorMensalCentavos: plano.valorMensalCentavos,
      taxaMatriculaCentavos: taxa,
    });

    // 7. Grava a assinatura E as mensalidades juntas, e devolve tudo
    return this.prisma.assinatura.create({
      data: {
        alunoId: aluno.id,
        planoId: plano.id,
        unidadeId: unidade.id,
        formaPagamento: dados.formaPagamento,
        inicio: new Date(hoje),
        fim: new Date(cronograma.fim),
        mensalidades: {
          // transforma cada parcela: o vencimento vira uma data de verdade para o banco
          create: cronograma.parcelas.map((p) => ({ ...p, vencimento: new Date(p.vencimento) })),
        },
      },
      include: { mensalidades: { orderBy: [{ vencimento: 'asc' }, { taxaMatricula: 'desc' }] } },
    });
  }
}
