import { Controller, HttpCode, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { Perfis, UsuarioAtual } from '../auth/permissoes.decorators';
import type { DadosDoToken } from '../auth/token.service';
import { MensalidadesService } from './mensalidades.service';

@Controller('mensalidades')
export class MensalidadesController {
  constructor(private readonly mensalidadesService: MensalidadesService) {}

  // POST /mensalidades/:id/pagamento → o aluno paga uma mensalidade DELE
  @Perfis('ALUNO')
  @Post(':id/pagamento')
  @HttpCode(200)
  pagar(@UsuarioAtual() usuario: DadosDoToken, @Param('id', ParseUUIDPipe) id: string) {
    return this.mensalidadesService.pagar(usuario.sub, id);
  }
}
