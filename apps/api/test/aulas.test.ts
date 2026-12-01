import type { INestApplication } from '@nestjs/common';
import { aulaNaGradeSchema, aulaSchema } from '@pulsefit/contracts';
import { hojeEmBrasilia, somarDias } from '@pulsefit/domain';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { PrismaService } from '../src/prisma/prisma.service';
import { criarApp, limparBanco, tokenDe } from './criar-app';

describe('modalidades, salas, instrutores e aulas', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let tokenAdmin: string;
  let centroId: string;

  /** Um dia daqui a N dias, às HH:MM de Brasília */
  const emDias = (n: number, hora: string) => `${somarDias(hojeEmBrasilia(), n)}T${hora}:00-03:00`;

  const comoAdmin = (metodo: 'get' | 'post', url: string) =>
    request(app.getHttpServer())[metodo](url).set('Authorization', `Bearer ${tokenAdmin}`);

  /** Cria modalidade + sala + instrutor pela API e devolve os ids */
  async function montarCenario() {
    const spinning = await comoAdmin('post', '/modalidades').send({
      nome: 'Spinning',
      nivel: 'INTERMEDIARIO',
    });
    const yoga = await comoAdmin('post', '/modalidades').send({ nome: 'Yoga', nivel: 'INICIANTE' });
    const sala = await comoAdmin('post', '/salas').send({
      unidadeId: centroId,
      nome: 'Sala 1',
      capacidade: 20,
    });
    const ana = await comoAdmin('post', '/instrutores').send({
      nome: 'Ana Lima',
      email: 'ana@pulsefit.dev',
      senha: 'senha-da-ana',
      cpf: '529.982.247-25',
      cref: '012345-G/SP',
      modalidadeIds: [spinning.body.id],
    });
    return {
      spinningId: spinning.body.id as string,
      yogaId: yoga.body.id as string,
      salaId: sala.body.id as string,
      anaId: ana.body.id as string,
    };
  }

  beforeAll(async () => {
    ({ app, prisma } = await criarApp());
  });

  beforeEach(async () => {
    await limparBanco(prisma);
    tokenAdmin = await tokenDe(app, 'ADMIN');
    centroId = (
      await prisma.unidade.create({
        data: { nome: 'Centro', cidade: 'São Paulo', estado: 'SP', capacidadeMaxima: 120 },
      })
    ).id;
  });

  afterAll(async () => {
    await app.close();
  });

  describe('cadastros', () => {
    it('ADMIN cadastra modalidade, sala e instrutor', async () => {
      const ids = await montarCenario();
      expect(Object.values(ids).every(Boolean)).toBe(true);

      const instrutores = await comoAdmin('get', '/instrutores');
      expect(instrutores.body[0]).toMatchObject({
        nome: 'Ana Lima',
        cref: '012345-G/SP',
        usuario: { email: 'ana@pulsefit.dev', perfil: 'INSTRUTOR' },
        modalidades: [{ nome: 'Spinning' }],
      });
      expect(JSON.stringify(instrutores.body)).not.toContain('senha');
    });

    it('o instrutor cadastrado consegue fazer login', async () => {
      await montarCenario();
      const login = await request(app.getHttpServer())
        .post('/auth/login')
        .send({ email: 'ana@pulsefit.dev', senha: 'senha-da-ana' });
      expect(login.body.usuario?.perfil).toBe('INSTRUTOR');
    });

    it('modalidade com nome repetido: 409', async () => {
      await comoAdmin('post', '/modalidades').send({ nome: 'Yoga', nivel: 'INICIANTE' });
      const res = await comoAdmin('post', '/modalidades').send({ nome: 'Yoga', nivel: 'AVANCADO' });
      expect(res.status).toBe(409);
    });

    it('instrutor com modalidade que não existe: 400', async () => {
      const res = await comoAdmin('post', '/instrutores').send({
        nome: 'Carlos Souza',
        email: 'carlos@pulsefit.dev',
        senha: 'senha-do-carlos',
        cpf: '111.444.777-35',
        cref: '999999-G/SP',
        modalidadeIds: ['00000000-0000-4000-8000-000000000000'],
      });
      expect(res.status).toBe(400);
      expect(await prisma.instrutor.count()).toBe(0);
    });

    it('modalidades são públicas; cadastrar é só do ADMIN', async () => {
      expect((await request(app.getHttpServer()).get('/modalidades')).status).toBe(200);
      const res = await request(app.getHttpServer())
        .post('/modalidades')
        .set('Authorization', `Bearer ${await tokenDe(app, 'INSTRUTOR')}`)
        .send({ nome: 'Pilates', nivel: 'INICIANTE' });
      expect(res.status).toBe(403);
    });

    it('salas filtradas por unidade', async () => {
      await montarCenario();
      const res = await request(app.getHttpServer()).get(`/salas?unidadeId=${centroId}`);
      expect(res.body.map((s: { nome: string }) => s.nome)).toEqual(['Sala 1']);
    });
  });

  describe('POST /aulas', () => {
    it('ADMIN cria uma aula de 50 minutos: 201', async () => {
      const c = await montarCenario();
      const res = await comoAdmin('post', '/aulas').send({
        modalidadeId: c.spinningId,
        instrutorId: c.anaId,
        salaId: c.salaId,
        inicio: emDias(2, '19:00'),
        duracaoMin: 50,
        vagas: 20,
      });

      expect(res.status).toBe(201);
      expect(aulaSchema.safeParse(res.body).success).toBe(true);
      expect(new Date(res.body.fim).getTime() - new Date(res.body.inicio).getTime()).toBe(
        50 * 60_000,
      );
      expect(res.body.vagasOcupadas).toBe(0);
    });

    it('🛡️ mesma sala no mesmo horário: 409 com mensagem clara', async () => {
      const c = await montarCenario();
      const aula = {
        modalidadeId: c.spinningId,
        instrutorId: c.anaId,
        salaId: c.salaId,
        duracaoMin: 50,
        vagas: 20,
      };
      await comoAdmin('post', '/aulas').send({ ...aula, inicio: emDias(2, '19:00') });
      const res = await comoAdmin('post', '/aulas').send({ ...aula, inicio: emDias(2, '19:30') });

      expect(res.status).toBe(409);
      expect(res.body.message).toBe('A sala já tem uma aula nesse horário');
      expect(await prisma.aula.count()).toBe(1);
    });

    it('🛡️ mesmo instrutor em outra sala, no mesmo horário: 409', async () => {
      const c = await montarCenario();
      const sala2 = await comoAdmin('post', '/salas').send({
        unidadeId: centroId,
        nome: 'Sala 2',
        capacidade: 20,
      });
      const aula = { modalidadeId: c.spinningId, instrutorId: c.anaId, duracaoMin: 50, vagas: 20 };
      await comoAdmin('post', '/aulas').send({
        ...aula,
        salaId: c.salaId,
        inicio: emDias(2, '19:00'),
      });
      const res = await comoAdmin('post', '/aulas').send({
        ...aula,
        salaId: sala2.body.id,
        inicio: emDias(2, '19:10'),
      });

      expect(res.status).toBe(409);
      expect(res.body.message).toBe('O instrutor já tem uma aula nesse horário');
    });

    it('aula que começa quando a outra termina: pode', async () => {
      const c = await montarCenario();
      const aula = {
        modalidadeId: c.spinningId,
        instrutorId: c.anaId,
        salaId: c.salaId,
        duracaoMin: 50,
        vagas: 20,
      };
      await comoAdmin('post', '/aulas').send({ ...aula, inicio: emDias(2, '19:00') });
      const res = await comoAdmin('post', '/aulas').send({ ...aula, inicio: emDias(2, '19:50') });
      expect(res.status).toBe(201);
    });

    it('instrutor que não dá aquela modalidade: 400', async () => {
      const c = await montarCenario();
      const res = await comoAdmin('post', '/aulas').send({
        modalidadeId: c.yogaId, // a Ana só dá Spinning
        instrutorId: c.anaId,
        salaId: c.salaId,
        inicio: emDias(2, '19:00'),
        duracaoMin: 50,
        vagas: 20,
      });
      expect(res.status).toBe(400);
      expect(res.body.message).toBe('Ana Lima não dá aulas de Yoga');
    });

    it('mais vagas do que a sala comporta: 400', async () => {
      const c = await montarCenario();
      const res = await comoAdmin('post', '/aulas').send({
        modalidadeId: c.spinningId,
        instrutorId: c.anaId,
        salaId: c.salaId,
        inicio: emDias(2, '19:00'),
        duracaoMin: 50,
        vagas: 25,
      });
      expect(res.status).toBe(400);
    });

    it('aula no passado: 400', async () => {
      const c = await montarCenario();
      const res = await comoAdmin('post', '/aulas').send({
        modalidadeId: c.spinningId,
        instrutorId: c.anaId,
        salaId: c.salaId,
        inicio: emDias(-1, '19:00'),
        duracaoMin: 50,
        vagas: 20,
      });
      expect(res.status).toBe(400);
    });

    it('INSTRUTOR não cria aula: 403', async () => {
      const res = await request(app.getHttpServer())
        .post('/aulas')
        .set('Authorization', `Bearer ${await tokenDe(app, 'INSTRUTOR')}`)
        .send({});
      expect(res.status).toBe(403);
    });
  });

  describe('GET /aulas (grade)', () => {
    it('mostra as aulas dos próximos 7 dias, em ordem, com vagas restantes', async () => {
      const c = await montarCenario();
      const aula = {
        modalidadeId: c.spinningId,
        instrutorId: c.anaId,
        salaId: c.salaId,
        duracaoMin: 50,
        vagas: 20,
      };
      await comoAdmin('post', '/aulas').send({ ...aula, inicio: emDias(3, '07:00') });
      await comoAdmin('post', '/aulas').send({ ...aula, inicio: emDias(1, '19:00') });
      await comoAdmin('post', '/aulas').send({ ...aula, inicio: emDias(20, '19:00') }); // fora

      const res = await request(app.getHttpServer())
        .get('/aulas')
        .set('Authorization', `Bearer ${await tokenDe(app, 'ALUNO')}`);

      expect(res.status).toBe(200);
      expect(res.body).toHaveLength(2);
      expect(res.body.every((a: unknown) => aulaNaGradeSchema.safeParse(a).success)).toBe(true);
      expect(res.body[0]).toMatchObject({
        inicio: new Date(emDias(1, '19:00')).toISOString(),
        vagasRestantes: 20,
        modalidade: { nome: 'Spinning' },
        instrutor: { nome: 'Ana Lima' },
        sala: { nome: 'Sala 1' },
      });
    });

    it('aula cancelada não aparece', async () => {
      const c = await montarCenario();
      const criada = await comoAdmin('post', '/aulas').send({
        modalidadeId: c.spinningId,
        instrutorId: c.anaId,
        salaId: c.salaId,
        inicio: emDias(1, '19:00'),
        duracaoMin: 50,
        vagas: 20,
      });
      await prisma.aula.update({
        where: { id: criada.body.id },
        data: { canceladaEm: new Date() },
      });

      const res = await comoAdmin('get', '/aulas');
      expect(res.body).toEqual([]);
    });

    it('precisa estar logado: 401', async () => {
      expect((await request(app.getHttpServer()).get('/aulas')).status).toBe(401);
    });
  });
});
