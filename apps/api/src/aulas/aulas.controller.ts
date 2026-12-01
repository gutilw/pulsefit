import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import {
  criarAulaSchema,
  criarSerieSchema,
  filtroGradeSchema,
  type CriarAula,
  type CriarSerie,
  type FiltroGrade,
} from '@pulsefit/contracts';
import { Perfis } from '../auth/permissoes.decorators';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { AulasService } from './aulas.service';

@Controller('aulas')
export class AulasController {
  constructor(private readonly aulasService: AulasService) {}

  // A grade: qualquer pessoa logada vê
  @Get()
  grade(@Query(new ZodValidationPipe(filtroGradeSchema)) filtro: FiltroGrade) {
    return this.aulasService.grade(filtro);
  }

  @Perfis('ADMIN')
  @Post()
  criar(@Body(new ZodValidationPipe(criarAulaSchema)) dados: CriarAula) {
    return this.aulasService.criar(dados);
  }

  // "Toda terça e quinta às 19h, de tal dia até tal dia"
  @Perfis('ADMIN')
  @Post('serie')
  criarSerie(@Body(new ZodValidationPipe(criarSerieSchema)) dados: CriarSerie) {
    return this.aulasService.criarSerie(dados);
  }
}
