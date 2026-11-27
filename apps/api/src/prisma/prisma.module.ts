import { Global, Module } from '@nestjs/common';
import { PrismaService } from './prisma.service';

// @Global: registrado uma vez aqui, o PrismaService fica disponível na API inteira.
@Global()
@Module({
  providers: [PrismaService],
  exports: [PrismaService],
})
export class PrismaModule {}
