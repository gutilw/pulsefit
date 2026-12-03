import { Controller, Get, Query } from '@nestjs/common';
import {
  evolucaoCargaQuerySchema,
  exerciciosFeitosQuerySchema,
  periodoQuerySchema,
  picosQuerySchema,
  type EvolucaoCargaQuery,
  type ExerciciosFeitosQuery,
  type PeriodoQuery,
  type PicosQuery,
} from '@pulsefit/contracts';
import { Perfis, UsuarioAtual } from '../auth/permissoes.decorators';
import type { DadosDoToken } from '../auth/token.service';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { EvolucaoCargaService } from './evolucao-carga.service';
import { RelatoriosService } from './relatorios.service';

@Controller('relatorios')
export class RelatoriosController {
  constructor(
    private readonly relatorios: RelatoriosService,
    private readonly evolucao: EvolucaoCargaService,
  ) {}

  // GET /relatorios/picos?unidadeId=...&semanas=8 → mapa de calor dia × hora
  @Perfis('ADMIN')
  @Get('picos')
  picos(@Query(new ZodValidationPipe(picosQuerySchema)) filtro: PicosQuery) {
    return this.relatorios.picos(filtro);
  }

  // GET /relatorios/modalidades?dias=30 → da mais procurada para a menos
  @Perfis('ADMIN')
  @Get('modalidades')
  modalidades(@Query(new ZodValidationPipe(periodoQuerySchema)) filtro: PeriodoQuery) {
    return this.relatorios.modalidades(filtro);
  }

  // GET /relatorios/ocupacao?dias=30 → ocupação média por modalidade e por instrutor
  @Perfis('ADMIN')
  @Get('ocupacao')
  ocupacao(@Query(new ZodValidationPipe(periodoQuerySchema)) filtro: PeriodoQuery) {
    return this.relatorios.ocupacao(filtro);
  }

  // GET /relatorios/inadimplencia → valor em aberto e % de alunos suspensos
  @Perfis('ADMIN')
  @Get('inadimplencia')
  inadimplencia() {
    return this.relatorios.inadimplencia();
  }

  // GET /relatorios/evolucao-carga?exercicioId=...(&alunoId=...) → gráfico de carga
  @Perfis('ALUNO', 'INSTRUTOR', 'ADMIN')
  @Get('evolucao-carga')
  evolucaoCarga(
    @UsuarioAtual() usuario: DadosDoToken,
    @Query(new ZodValidationPipe(evolucaoCargaQuerySchema)) filtro: EvolucaoCargaQuery,
  ) {
    return this.evolucao.evolucao(usuario, filtro.exercicioId, filtro.alunoId);
  }

  // GET /relatorios/exercicios-feitos(?alunoId=...) → para escolher qual gráfico ver
  @Perfis('ALUNO', 'INSTRUTOR', 'ADMIN')
  @Get('exercicios-feitos')
  exerciciosFeitos(
    @UsuarioAtual() usuario: DadosDoToken,
    @Query(new ZodValidationPipe(exerciciosFeitosQuerySchema)) filtro: ExerciciosFeitosQuery,
  ) {
    return this.evolucao.exerciciosFeitos(usuario, filtro.alunoId);
  }
}
