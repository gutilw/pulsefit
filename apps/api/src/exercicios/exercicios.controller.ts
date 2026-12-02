import { Controller, Get, Module } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

/** GET /exercicios: o catálogo, para o instrutor escolher ao montar a ficha (qualquer pessoa logada) */
@Controller('exercicios')
export class ExerciciosController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  listar() {
    return this.prisma.exercicio.findMany({
      select: { id: true, nome: true, grupoMuscular: true },
      orderBy: [{ grupoMuscular: 'asc' }, { nome: 'asc' }],
    });
  }
}

@Module({ controllers: [ExerciciosController] })
export class ExerciciosModule {}
