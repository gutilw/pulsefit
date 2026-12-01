import { BadRequestException, Injectable } from '@nestjs/common';
import type { CriarInstrutor } from '@pulsefit/contracts';
import { gerarHashSenha } from '../auth/senha';
import { PrismaService } from '../prisma/prisma.service';

// Traz junto o usuário (sem senha!) e as modalidades que o instrutor dá
const detalhes = {
  usuario: { select: { id: true, email: true, perfil: true } },
  modalidades: { select: { id: true, nome: true }, orderBy: { nome: 'asc' } },
} as const;

@Injectable()
export class InstrutoresService {
  constructor(private readonly prisma: PrismaService) {}

  listar() {
    return this.prisma.instrutor.findMany({ orderBy: { nome: 'asc' }, include: detalhes });
  }

  async criar(dados: CriarInstrutor) {
    const { email, senha, modalidadeIds, ...ficha } = dados;

    const encontradas = await this.prisma.modalidade.count({
      where: { id: { in: modalidadeIds } },
    });
    if (encontradas !== new Set(modalidadeIds).size) {
      throw new BadRequestException('Alguma modalidade informada não existe');
    }

    return this.prisma.instrutor.create({
      data: {
        ...ficha,
        usuario: { create: { email, senhaHash: await gerarHashSenha(senha), perfil: 'INSTRUTOR' } },
        // "connect": liga a modalidades que JÁ existem (muitos para muitos)
        modalidades: { connect: modalidadeIds.map((id) => ({ id })) },
      },
      include: detalhes,
    });
  }
}
