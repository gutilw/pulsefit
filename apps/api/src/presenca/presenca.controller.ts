import { Controller, HttpCode, Post } from '@nestjs/common';
import { Perfis } from '../auth/permissoes.decorators';
import { PresencaService } from './presenca.service';

// Para o admin rodar os robôs na hora (eles já rodam sozinhos de tempos em tempos)
@Controller('presenca')
export class PresencaController {
  constructor(private readonly presenca: PresencaService) {}

  @Perfis('ADMIN')
  @Post('saida-automatica')
  @HttpCode(200)
  saidaAutomatica() {
    return this.presenca.saidaAutomatica();
  }

  @Perfis('ADMIN')
  @Post('marcar-faltas')
  @HttpCode(200)
  marcarFaltas() {
    return this.presenca.marcarFaltas();
  }
}
