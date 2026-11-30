import { Global, Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { PrismaErrosFilter } from './prisma-erros.filter';
import { PrismaService } from './prisma.service';

// @Global: registrado uma vez aqui, o PrismaService fica disponível na API inteira.
@Global()
@Module({
  providers: [PrismaService, { provide: APP_FILTER, useClass: PrismaErrosFilter }],
  exports: [PrismaService],
})
export class PrismaModule {}
