import { Controller, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { Perfis, UsuarioAtual } from '../auth/permissoes.decorators';
import type { DadosDoToken } from '../auth/token.service';
import { ReservasService } from './reservas.service';

// O endereço fica "dentro" da aula: POST /aulas/<id da aula>/reservas
@Controller('aulas/:aulaId/reservas')
export class ReservasController {
  constructor(private readonly reservasService: ReservasService) {}

  // Só o aluno reserva, e sempre para ele mesmo (quem é ele vem da pulseira)
  @Perfis('ALUNO')
  @Post()
  reservar(@UsuarioAtual() usuario: DadosDoToken, @Param('aulaId', ParseUUIDPipe) aulaId: string) {
    return this.reservasService.reservar(usuario.sub, aulaId);
  }
}
