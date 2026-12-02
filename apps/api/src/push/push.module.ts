import { Global, Module } from '@nestjs/common';
import { criarEnviadorPush, EnviadorPush } from './enviador-push';
import { InscricoesPushService } from './inscricoes-push.service';
import { PushController } from './push.controller';
import { PushService } from './push.service';

/**
 * Notificações push. @Global: qualquer parte da API pode pedir o PushService
 * (reservas, robôs...) sem importar este módulo.
 */
@Global()
@Module({
  controllers: [PushController],
  providers: [
    PushService,
    InscricoesPushService,
    { provide: EnviadorPush, useFactory: criarEnviadorPush },
  ],
  exports: [PushService],
})
export class PushModule {}
