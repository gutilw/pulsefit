import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { RegistrarCheckin } from '@pulsefit/contracts';
import {
  aulaContaComoPresenca,
  conferirCodigoQr,
  lerConteudoDoQr,
  motivoParaRecusarCheckin,
} from '@pulsefit/domain';
import { LotacaoService } from '../lotacao/lotacao.service';
import { PrismaService } from '../prisma/prisma.service';
import { travarUnidade } from '../unidades/travar-unidade';

@Injectable()
export class CheckinsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly lotacao: LotacaoService,
  ) {}

  async registrar(dados: RegistrarCheckin) {
    // 1. Ler o QR ("idDoAluno.codigo")
    const qr = lerConteudoDoQr(dados.qr);
    if (!qr) throw new BadRequestException('QR inválido');

    // 2. O aluno do QR, e o código confere com o segredo dele e com a hora de agora?
    const aluno = await this.prisma.aluno.findUnique({ where: { id: qr.alunoId } });
    if (!aluno?.segredoQr) throw new BadRequestException('QR inválido');
    if (!(await conferirCodigoQr(aluno.segredoQr, qr.codigo))) {
      throw new BadRequestException('QR expirado. Peça para o aluno mostrar o QR de novo');
    }

    const resultado = await this.prisma.$transaction(async (tx) => {
      // 3. 🔒 Catraca da unidade: um check-in por vez, para a lotação nunca estourar
      const unidade = await travarUnidade(tx, dados.unidadeId);
      if (!unidade) throw new NotFoundException('Unidade não encontrada');

      // 4. Junta as informações para a SUA regra (tarefa 33)
      const assinatura = await tx.assinatura.findFirst({
        where: { alunoId: aluno.id, status: { not: 'CANCELADA' } },
        orderBy: { criadoEm: 'desc' },
        include: { plano: true },
      });
      const lotacaoAtual = await tx.checkin.count({
        where: { unidadeId: unidade.id, saida: null },
      });

      const motivo = motivoParaRecusarCheckin({
        assinaturaAtiva: assinatura?.status === 'ATIVA',
        acessoTodasUnidades: assinatura?.plano.acessoTodasUnidades ?? false,
        unidadeDeOrigemId: assinatura?.unidadeId ?? '',
        unidadeDoCheckinId: unidade.id,
        lotacaoAtual,
        capacidadeMaxima: unidade.capacidadeMaxima,
      });
      if (motivo) throw new ConflictException(motivo);

      // 5. Grava a entrada
      const checkin = await tx.checkin.create({
        data: { alunoId: aluno.id, unidadeId: unidade.id },
      });

      // 6. As aulas reservadas NESTA unidade que contam como presença viram PRESENTE
      const reservas = await tx.reserva.findMany({
        where: {
          alunoId: aluno.id,
          status: 'CONFIRMADA',
          aula: { sala: { unidadeId: unidade.id } },
        },
        include: { aula: { include: { modalidade: true } } },
      });
      const presentes = reservas.filter((r) => aulaContaComoPresenca(r.aula, checkin.entrada));
      if (presentes.length > 0) {
        await tx.reserva.updateMany({
          where: { id: { in: presentes.map((r) => r.id) } },
          data: { status: 'PRESENTE' },
        });
      }

      return {
        checkin,
        presencas: presentes.map((r) => ({ aulaId: r.aulaId, modalidade: r.aula.modalidade.nome })),
      };
    });

    // 7. 📡 Avisa a lotação ao vivo (só DEPOIS que a entrada foi gravada de verdade)
    const lotacao = await this.lotacao.avisarMudanca(dados.unidadeId);
    return { ...resultado, aluno: { id: aluno.id, nome: aluno.nome }, lotacao };
  }

  async registrarSaida(checkinId: string) {
    // A hora da saída vem do RELÓGIO DO BANCO (now()), o mesmo que marcou a entrada.
    // Só grava se a saída ainda estiver vazia (protege contra "sair duas vezes").
    const alterados = await this.prisma.$executeRaw`
      UPDATE "Checkin" SET "saida" = now()
      WHERE "id" = ${checkinId}::uuid AND "saida" IS NULL
    `;
    const checkin = await this.prisma.checkin.findUnique({ where: { id: checkinId } });
    if (!checkin) throw new NotFoundException('Check-in não encontrado');
    if (alterados === 0) throw new ConflictException('A saída deste aluno já foi registrada');

    const lotacao = await this.lotacao.avisarMudanca(checkin.unidadeId);
    return { checkin, lotacao };
  }
}
