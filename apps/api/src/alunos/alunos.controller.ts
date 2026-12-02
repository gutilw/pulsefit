import { Body, Controller, Get, Post } from '@nestjs/common';
import { criarAlunoSchema, type CriarAluno } from '@pulsefit/contracts';
import { Perfis } from '../auth/permissoes.decorators';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { AlunosService } from './alunos.service';

@Controller('alunos')
export class AlunosController {
  constructor(private readonly alunosService: AlunosService) {}

  // Só a equipe (admin e recepção) vê a lista de alunos
  @Perfis('ADMIN', 'RECEPCAO')
  @Get()
  listar() {
    return this.alunosService.listar();
  }

  // Só id e nome (sem CPF, telefone...): o instrutor escolhe de quem é a ficha
  @Perfis('ADMIN', 'RECEPCAO', 'INSTRUTOR')
  @Get('resumo')
  resumo() {
    return this.alunosService.resumo();
  }

  // Só a equipe (admin e recepção) cadastra alunos
  @Perfis('ADMIN', 'RECEPCAO')
  @Post()
  criar(@Body(new ZodValidationPipe(criarAlunoSchema)) dados: CriarAluno) {
    return this.alunosService.criar(dados);
  }
}
