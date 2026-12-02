import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import {
  criarFichaSchema,
  novaVersaoFichaSchema,
  type CriarFicha,
  type NovaVersaoFicha,
} from '@pulsefit/contracts';
import { Perfis, UsuarioAtual } from '../auth/permissoes.decorators';
import type { DadosDoToken } from '../auth/token.service';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { FichasService } from './fichas.service';

@Controller('fichas')
export class FichasController {
  constructor(private readonly fichasService: FichasService) {}

  // POST /fichas → o instrutor cria a ficha de um aluno
  @Perfis('INSTRUTOR')
  @Post()
  criar(
    @UsuarioAtual() usuario: DadosDoToken,
    @Body(new ZodValidationPipe(criarFichaSchema)) dados: CriarFicha,
  ) {
    return this.fichasService.criar(usuario.sub, dados);
  }

  // POST /fichas/:id/versoes → o instrutor "edita" (cria a versão seguinte)
  @Perfis('INSTRUTOR')
  @Post(':id/versoes')
  novaVersao(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(novaVersaoFichaSchema)) dados: NovaVersaoFicha,
  ) {
    return this.fichasService.novaVersao(id, dados);
  }

  // GET /fichas/minhas → o aluno vê as fichas dele
  @Perfis('ALUNO')
  @Get('minhas')
  minhas(@UsuarioAtual() usuario: DadosDoToken) {
    return this.fichasService.minhas(usuario.sub);
  }

  // GET /fichas?alunoId=... → o instrutor vê as fichas de um aluno
  @Perfis('INSTRUTOR')
  @Get()
  doAluno(@Query('alunoId', ParseUUIDPipe) alunoId: string) {
    return this.fichasService.doAluno(alunoId);
  }
}
