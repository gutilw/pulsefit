import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Put } from '@nestjs/common';
import {
  criarUnidadeSchema,
  salvarEnderecoSchema,
  salvarHorariosSchema,
  type CriarUnidade,
  type SalvarEndereco,
  type SalvarHorarios,
} from '@pulsefit/contracts';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { UnidadesService } from './unidades.service';
import { Perfis, Publico } from '../auth/permissoes.decorators';

@Controller('unidades')
export class UnidadesController {
  // O balcão "chama" o funcionário dos fundos quando precisa
  constructor(private readonly unidadesService: UnidadesService) {}

  // Quem CONSULTA a lista (com endereço e horários)
  @Publico()
  @Get()
  listar() {
    return this.unidadesService.listar();
  }

  // Quem ENVIA uma unidade nova para cadastrar
  @Perfis('ADMIN')
  @Post()
  criar(@Body(new ZodValidationPipe(criarUnidadeSchema)) dados: CriarUnidade) {
    return this.unidadesService.criar(dados);
  }

  // PUT /unidades/:id/endereco → cadastra ou atualiza o endereço
  @Perfis('ADMIN')
  @Put(':id/endereco')
  salvarEndereco(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(salvarEnderecoSchema)) dados: SalvarEndereco,
  ) {
    return this.unidadesService.salvarEndereco(id, dados);
  }

  // PUT /unidades/:id/horarios → troca a semana inteira de horários
  @Perfis('ADMIN')
  @Put(':id/horarios')
  salvarHorarios(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(salvarHorariosSchema)) dados: SalvarHorarios,
  ) {
    return this.unidadesService.salvarHorarios(id, dados);
  }
}
