import type { INestApplication } from '@nestjs/common';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../src/prisma/prisma.service';
import { EnviadorPush } from '../src/push/enviador-push';
import { PushService } from '../src/push/push.service';
import { criarApp, limparBanco } from './criar-app';

describe('PushService (o carteiro das notificações)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let usuarioId: string;

  const aviso = { titulo: 'PulseFit', corpo: 'Oi!', url: '/' };

  async function inscrever(n: number) {
    return prisma.inscricaoPush.create({
      data: { usuarioId, endpoint: `https://push.exemplo/${n}`, p256dh: 'p', auth: 'a' },
    });
  }

  beforeAll(async () => {
    ({ app, prisma } = await criarApp());
  });

  beforeEach(async () => {
    await limparBanco(prisma);
    usuarioId = (
      await prisma.usuario.create({
        data: { email: 'a@email.com', senhaHash: 'x', perfil: 'ALUNO' },
      })
    ).id;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await app.close();
  });

  it('manda para todos os aparelhos da pessoa', async () => {
    await inscrever(1);
    await inscrever(2);
    const enviar = vi.spyOn(app.get(EnviadorPush), 'enviar').mockResolvedValue('ENTREGUE');

    const entregues = await app.get(PushService).avisar(usuarioId, aviso);

    expect(entregues).toBe(2);
    expect(enviar).toHaveBeenCalledTimes(2);
    expect(enviar).toHaveBeenCalledWith(
      expect.objectContaining({ endpoint: 'https://push.exemplo/1' }),
      aviso,
    );
  });

  it('aparelho que cancelou (EXPIRADA) tem o endereço apagado', async () => {
    const velha = await inscrever(1);
    await inscrever(2);
    vi.spyOn(app.get(EnviadorPush), 'enviar').mockImplementation(async (destino) =>
      destino.endpoint === velha.endpoint ? 'EXPIRADA' : 'ENTREGUE',
    );

    expect(await app.get(PushService).avisar(usuarioId, aviso)).toBe(1);
    expect(await prisma.inscricaoPush.findUnique({ where: { id: velha.id } })).toBeNull();
    expect(await prisma.inscricaoPush.count()).toBe(1);
  });

  it('se o serviço de push falhar, NÃO lança erro (push nunca derruba a operação principal)', async () => {
    await inscrever(1);
    vi.spyOn(app.get(EnviadorPush), 'enviar').mockRejectedValue(new Error('fora do ar'));

    await expect(app.get(PushService).avisar(usuarioId, aviso)).resolves.toBe(0);
    expect(await prisma.inscricaoPush.count()).toBe(1); // erro temporário: não apaga
  });

  it('pessoa sem aparelhos inscritos: não manda nada', async () => {
    const enviar = vi.spyOn(app.get(EnviadorPush), 'enviar');
    expect(await app.get(PushService).avisar(usuarioId, aviso)).toBe(0);
    expect(enviar).not.toHaveBeenCalled();
  });
});
