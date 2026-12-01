import { Controller, Delete, Param, ParseUUIDPipe } from '@nestjs/common';
import { Perfis, UsuarioAtual } from '../auth/permissoes.decorators';
import type { DadosDoToken } from '../auth/token.service';
import { ReservasService } from './reservas.service';

@Controller('reservas')
export class ReservasDoAlunoController {
  constructor(private readonly reservasService: ReservasService) {}

  // DELETE /reservas/:id → o aluno cancela uma reserva DELE
  @Perfis('ALUNO')
  @Delete(':id')
  cancelar(@UsuarioAtual() usuario: DadosDoToken, @Param('id', ParseUUIDPipe) id: string) {
    return this.reservasService.cancelar(usuario.sub, id);
  }
}
