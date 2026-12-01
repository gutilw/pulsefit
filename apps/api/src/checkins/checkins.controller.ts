import { Body, Controller, HttpCode, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { registrarCheckinSchema, type RegistrarCheckin } from '@pulsefit/contracts';
import { Perfis } from '../auth/permissoes.decorators';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { CheckinsService } from './checkins.service';

@Controller('checkins')
export class CheckinsController {
  constructor(private readonly checkins: CheckinsService) {}

  // A recepção lê o QR do aluno e registra a entrada
  @Perfis('RECEPCAO', 'ADMIN')
  @Post()
  registrar(@Body(new ZodValidationPipe(registrarCheckinSchema)) dados: RegistrarCheckin) {
    return this.checkins.registrar(dados);
  }

  // A recepção registra a saída
  @Perfis('RECEPCAO', 'ADMIN')
  @Post(':id/saida')
  @HttpCode(200)
  saida(@Param('id', ParseUUIDPipe) id: string) {
    return this.checkins.registrarSaida(id);
  }
}
