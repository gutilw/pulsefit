import { Controller, Get } from '@nestjs/common';
import { Perfis, UsuarioAtual } from '../auth/permissoes.decorators';
import type { DadosDoToken } from '../auth/token.service';
import { QrService } from './qr.service';

@Controller('qr')
export class QrController {
  constructor(private readonly qr: QrService) {}

  // GET /qr/meu-segredo → o segredo para o celular do aluno gerar o QR
  @Perfis('ALUNO')
  @Get('meu-segredo')
  meuSegredo(@UsuarioAtual() usuario: DadosDoToken) {
    return this.qr.meuSegredo(usuario.sub);
  }
}
