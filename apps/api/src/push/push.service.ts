import { Injectable, Logger } from '@nestjs/common';
import type { AvisoPush } from '@pulsefit/contracts';
import { PrismaService } from '../prisma/prisma.service';
import { EnviadorPush } from './enviador-push';

/**
 * 🔔 O CARTEIRO DAS NOTIFICAÇÕES.
 * `avisar(usuarioId, aviso)` manda para TODOS os aparelhos inscritos daquela pessoa.
 *
 * Regra de ouro: push é um "extra". Se falhar, NUNCA derruba a operação principal
 * (a reserva continua feita, o pagamento continua pago). Por isso aqui nada lança erro.
 */
@Injectable()
export class PushService {
  private readonly logger = new Logger(PushService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly enviador: EnviadorPush,
  ) {}

  /** Devolve em quantos aparelhos a notificação foi entregue */
  async avisar(usuarioId: string, aviso: AvisoPush): Promise<number> {
    let entregues = 0;
    try {
      const inscricoes = await this.prisma.inscricaoPush.findMany({ where: { usuarioId } });
      for (const inscricao of inscricoes) {
        try {
          const resultado = await this.enviador.enviar(inscricao, aviso);
          if (resultado === 'EXPIRADA') {
            // O aparelho não quer mais (ou não existe mais): limpa o endereço velho
            await this.prisma.inscricaoPush.deleteMany({ where: { id: inscricao.id } });
          } else {
            entregues++;
          }
        } catch (erro) {
          this.logger.warn(`Falha ao enviar push: ${(erro as Error).message}`);
        }
      }
    } catch (erro) {
      this.logger.warn(`Falha ao buscar inscrições de push: ${(erro as Error).message}`);
    }
    return entregues;
  }
}
