import { Injectable } from '@nestjs/common';
import type { CriarAluno } from '@pulsefit/contracts';
import { gerarHashSenha } from '../auth/senha';
import { PrismaService } from '../prisma/prisma.service';

// "Traga junto o usuário, mas SÓ o id, o e-mail e o perfil (nada de senha!)"
const comUsuarioSemSenha = {
  usuario: { select: { id: true, email: true, perfil: true } },
} as const;

@Injectable()
export class AlunosService {
  constructor(private readonly prisma: PrismaService) {}

  // Lista os alunos em ordem alfabética, cada um com o seu usuário
  listar() {
    return this.prisma.aluno.findMany({
      orderBy: { nome: 'asc' },
      include: comUsuarioSemSenha,
    });
  }

  // Só id e nome, em ordem alfabética
  resumo() {
    return this.prisma.aluno.findMany({
      select: { id: true, nome: true },
      orderBy: { nome: 'asc' },
    });
  }

  // Cria o login E a ficha do aluno, de uma vez só
  async criar(dados: CriarAluno) {
    // Separa: email e senha vão para o Usuario; o resto ("ficha") vai para o Aluno
    const { email, senha, ...ficha } = dados;

    return this.prisma.aluno.create({
      data: {
        ...ficha,
        usuario: {
          create: {
            email,
            senhaHash: await gerarHashSenha(senha),
            perfil: 'ALUNO',
          },
        },
      },
      include: comUsuarioSemSenha,
    });
  }
}
