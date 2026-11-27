import { Module } from '@nestjs/common';

/**
 * Módulo raiz: é aqui que cada "pedaço" da API (health, alunos, aulas...)
 * é registrado. Hoje ainda está vazio.
 */
@Module({
  imports: [],
  controllers: [],
  providers: [],
})
export class AppModule {}
