import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import { Perfis, UsuarioAtual } from '../auth/permissoes.decorators';
import type { DadosDoToken } from '../auth/token.service';
import { TurmasService } from './turmas.service';

@Controller('turmas')
export class TurmasController {
  constructor(private readonly turmas: TurmasService) {}

  // GET /turmas → as aulas do instrutor logado (hoje e os próximos 7 dias)
  @Perfis('INSTRUTOR')
  @Get()
  minhas(@UsuarioAtual() usuario: DadosDoToken) {
    return this.turmas.minhas(usuario.sub);
  }

  // GET /turmas/:aulaId → os alunos inscritos numa aula (com vaga e na fila)
  @Perfis('INSTRUTOR', 'ADMIN')
  @Get(':aulaId')
  turma(@UsuarioAtual() usuario: DadosDoToken, @Param('aulaId', ParseUUIDPipe) aulaId: string) {
    return this.turmas.turma(usuario, aulaId);
  }
}
