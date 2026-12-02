import type { INestApplication } from '@nestjs/common';
import { chavePublicaPushSchema } from '@pulsefit/contracts';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { TokenService } from '../src/auth/token.service';
import type { PrismaService } from '../src/prisma/prisma.service';
import { EnviadorPush } from '../src/push/enviador-push';
import { criarApp, limparBanco } from './criar-app';

describe('Inscrições de push (/push)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let ana: { id: string; token: string };
  let beto: { id: string; token: string };

  const http = () => request(app.getHttpServer());

  /** O que o navegador gera ao se inscrever (formato do PushSubscription.toJSON()) */
  const aparelho = (n: number, chave = 'chave') => ({
    endpoint: `https://fcm.googleapis.com/fcm/send/aparelho-${n}`,
    keys: { p256dh: `${chave}-p256dh`, auth: `${chave}-auth` },
  });

  async function criarUsuario(email: string) {
    const u = await prisma.usuario.create({ data: { email, senhaHash: 'x', perfil: 'ALUNO' } });
    return { id: u.id, token: await app.get(TokenService).gerarAccessToken(u) };
  }

  const inscrever = (token: string, corpo: object) =>
    http().post('/push/inscricoes').set('Authorization', `Bearer ${token}`).send(corpo);

  beforeAll(async () => {
    ({ app, prisma } = await criarApp());
  });

  beforeEach(async () => {
    await limparBanco(prisma);
    ana = await criarUsuario('ana@email.com');
    beto = await criarUsuario('beto@email.com');
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  afterAll(async () => {
    await app.close();
  });

  describe('GET /push/chave-publica', () => {
    it('entrega a chave pública (a privada nunca sai do servidor)', async () => {
      vi.stubEnv('VAPID_PUBLIC_KEY', 'chave-publica-de-teste');
      vi.stubEnv('VAPID_PRIVATE_KEY', 'chave-privada-de-teste');

      const res = await http()
        .get('/push/chave-publica')
        .set('Authorization', `Bearer ${ana.token}`);

      expect(res.status).toBe(200);
      expect(chavePublicaPushSchema.parse(res.body)).toEqual({
        chavePublica: 'chave-publica-de-teste',
      });
      expect(JSON.stringify(res.body)).not.toContain('privada');
    });

    it('sem chaves no servidor: 503 (notificações não configuradas)', async () => {
      vi.stubEnv('VAPID_PUBLIC_KEY', '');
      const res = await http()
        .get('/push/chave-publica')
        .set('Authorization', `Bearer ${ana.token}`);
      expect(res.status).toBe(503);
    });
  });

  describe('POST /push/inscricoes', () => {
    it('guarda o endereço do aparelho para a pessoa logada (204)', async () => {
      const res = await inscrever(ana.token, aparelho(1));

      expect(res.status).toBe(204);
      expect(await prisma.inscricaoPush.findMany()).toMatchObject([
        {
          usuarioId: ana.id,
          endpoint: aparelho(1).endpoint,
          p256dh: 'chave-p256dh',
          auth: 'chave-auth',
        },
      ]);
    });

    it('o mesmo aparelho se inscrevendo de novo NÃO duplica (atualiza as chaves)', async () => {
      await inscrever(ana.token, aparelho(1));
      await inscrever(ana.token, aparelho(1, 'nova'));

      const inscricoes = await prisma.inscricaoPush.findMany();
      expect(inscricoes).toHaveLength(1);
      expect(inscricoes[0]).toMatchObject({ p256dh: 'nova-p256dh', auth: 'nova-auth' });
    });

    it('outra pessoa entrou no mesmo celular: o aparelho passa a ser dela', async () => {
      await inscrever(ana.token, aparelho(1));
      await inscrever(beto.token, aparelho(1));

      expect(await prisma.inscricaoPush.findMany()).toMatchObject([{ usuarioId: beto.id }]);
    });

    it('uma pessoa pode ter vários aparelhos', async () => {
      await inscrever(ana.token, aparelho(1));
      await inscrever(ana.token, aparelho(2));
      expect(await prisma.inscricaoPush.count({ where: { usuarioId: ana.id } })).toBe(2);
    });

    it('dados inválidos: 400 · sem login: 401', async () => {
      expect((await inscrever(ana.token, { endpoint: 'não é link' })).status).toBe(400);
      expect((await http().post('/push/inscricoes').send(aparelho(1))).status).toBe(401);
    });
  });

  describe('DELETE /push/inscricoes', () => {
    it('para de receber neste aparelho (204)', async () => {
      await inscrever(ana.token, aparelho(1));
      await inscrever(ana.token, aparelho(2));

      const res = await http()
        .delete('/push/inscricoes')
        .set('Authorization', `Bearer ${ana.token}`)
        .send({ endpoint: aparelho(1).endpoint });

      expect(res.status).toBe(204);
      expect((await prisma.inscricaoPush.findMany()).map((i) => i.endpoint)).toEqual([
        aparelho(2).endpoint,
      ]);
    });

    it('não apaga o aparelho de OUTRA pessoa', async () => {
      await inscrever(ana.token, aparelho(1));

      await http()
        .delete('/push/inscricoes')
        .set('Authorization', `Bearer ${beto.token}`)
        .send({ endpoint: aparelho(1).endpoint });

      expect(await prisma.inscricaoPush.count()).toBe(1);
    });
  });

  describe('POST /push/teste', () => {
    it('manda uma notificação de teste para os aparelhos de quem pediu', async () => {
      await inscrever(ana.token, aparelho(1));
      await inscrever(beto.token, aparelho(2));
      const enviar = vi.spyOn(app.get(EnviadorPush), 'enviar').mockResolvedValue('ENTREGUE');

      const res = await http().post('/push/teste').set('Authorization', `Bearer ${ana.token}`);

      expect(res.status).toBe(200);
      expect(res.body).toEqual({ entregues: 1 });
      expect(enviar).toHaveBeenCalledWith(
        expect.objectContaining({ endpoint: aparelho(1).endpoint }),
        expect.objectContaining({ titulo: expect.stringContaining('PulseFit'), url: '/' }),
      );
    });
  });
});
