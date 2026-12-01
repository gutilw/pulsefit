import { Controller, Get, Param, ParseUUIDPipe, Sse, type MessageEvent } from '@nestjs/common';
import { map, type Observable } from 'rxjs';
import { Perfis } from '../auth/permissoes.decorators';
import { LotacaoService } from './lotacao.service';

@Controller('unidades/:unidadeId/lotacao')
export class LotacaoController {
  constructor(private readonly lotacao: LotacaoService) {}

  // GET /unidades/:id/lotacao → o número de agora
  @Perfis('RECEPCAO', 'ADMIN')
  @Get()
  atual(@Param('unidadeId', ParseUUIDPipe) unidadeId: string) {
    return this.lotacao.contar(unidadeId);
  }

  /**
   * GET /unidades/:id/lotacao/stream → SSE (Server-Sent Events): a conexão fica ABERTA e o
   * servidor manda uma mensagem nova toda vez que alguém entra ou sai. É só servidor → tela,
   * por isso SSE é mais simples que WebSocket.
   */
  @Perfis('RECEPCAO', 'ADMIN')
  @Sse('stream')
  aoVivo(@Param('unidadeId', ParseUUIDPipe) unidadeId: string): Observable<MessageEvent> {
    return this.lotacao.acompanhar(unidadeId).pipe(map((dados) => ({ data: dados })));
  }
}
