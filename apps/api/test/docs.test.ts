import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { criarApp } from './criar-app';

interface Operacao {
  tags?: string[];
  description?: string;
  security?: unknown[];
  parameters?: { name: string; in: string; required?: boolean }[];
  requestBody?: {
    content: Record<
      string,
      { schema: { properties?: Record<string, unknown>; required?: string[] } }
    >;
  };
}
type Documento = {
  openapi: string;
  info: { title: string };
  paths: Record<string, Record<string, Operacao>>;
};

describe('Documentação da API (Swagger)', () => {
  let app: INestApplication;
  let doc: Documento;

  beforeAll(async () => {
    ({ app } = await criarApp());
    doc = (await request(app.getHttpServer()).get('/docs-json')).body as Documento;
  });

  afterAll(async () => {
    await app.close();
  });

  it('/docs abre a página do Swagger e /docs-json entrega o OpenAPI', async () => {
    const pagina = await request(app.getHttpServer()).get('/docs/');
    expect(pagina.status).toBe(200);
    expect(pagina.text).toContain('swagger');

    expect(doc.openapi).toMatch(/^3\./);
    expect(doc.info.title).toBe('PulseFit API');
  });

  it('todas as rotas da API aparecem, cada uma num grupo e dizendo quem pode usar', () => {
    for (const caminho of [
      '/auth/login',
      '/aulas',
      '/aulas/{aulaId}/reservas',
      '/checkins',
      '/fichas',
      '/execucoes/sync',
      '/push/inscricoes',
      '/relatorios/picos',
    ]) {
      expect(doc.paths, caminho).toHaveProperty([caminho]);
    }
    for (const item of Object.values(doc.paths)) {
      for (const operacao of Object.values(item)) {
        expect(operacao.tags).toHaveLength(1);
        expect(operacao.description).toMatch(/Perfis:|Pública|logada/);
      }
    }
  });

  it('o corpo das rotas vem dos contratos Zod (ex.: POST /fichas)', () => {
    const corpo = doc.paths['/fichas']!.post!.requestBody!.content['application/json']!.schema;
    expect(Object.keys(corpo.properties!)).toEqual(
      expect.arrayContaining(['alunoId', 'nome', 'validaAte', 'itens']),
    );
    expect(corpo.required).toEqual(
      expect.arrayContaining(['alunoId', 'nome', 'validaAte', 'itens']),
    );
  });

  it('os filtros (?a=b) também: unidadeId obrigatório, semanas opcional', () => {
    const parametros = doc.paths['/relatorios/picos']!.get!.parameters!;
    expect(parametros).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: 'unidadeId', in: 'query', required: true }),
        expect.objectContaining({ name: 'semanas', in: 'query', required: false }),
      ]),
    );
  });

  it('rotas públicas não pedem login; as outras pedem e dizem os perfis', () => {
    expect(doc.paths['/auth/login']!.post!.security).toEqual([]);
    expect(doc.paths['/health']!.get!.security).toEqual([]);
    expect(doc.paths['/relatorios/picos']!.get!.security).toBeUndefined(); // vale o padrão: login
    expect(doc.paths['/relatorios/picos']!.get!.description).toBe('Perfis: ADMIN.');
  });
});
