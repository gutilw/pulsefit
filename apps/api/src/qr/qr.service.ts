import { Injectable, NotFoundException } from '@nestjs/common';
import type { MeuSegredoQr } from '@pulsefit/contracts';
import { gerarSegredoQr } from '@pulsefit/domain';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class QrService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * O segredo do QR do aluno logado. Na primeira vez, sorteia e guarda.
   * O celular guarda esse segredo e gera os códigos sozinho (funciona até sem internet).
   */
  async meuSegredo(usuarioId: string): Promise<MeuSegredoQr> {
    const aluno = await this.prisma.aluno.findUnique({ where: { usuarioId } });
    if (!aluno) throw new NotFoundException('Cadastro de aluno não encontrado');
    if (aluno.segredoQr) return { alunoId: aluno.id, segredo: aluno.segredoQr };

    // Só grava se ainda estiver vazio: se duas telas pedirem juntas, as duas ficam com o mesmo
    await this.prisma.aluno.updateMany({
      where: { id: aluno.id, segredoQr: null },
      data: { segredoQr: gerarSegredoQr() },
    });
    const atualizado = await this.prisma.aluno.findUniqueOrThrow({ where: { id: aluno.id } });
    return { alunoId: atualizado.id, segredo: atualizado.segredoQr! };
  }
}
