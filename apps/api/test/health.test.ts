import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { healthResponseSchema } from '@pulsefit/contracts';
import { criarApp } from './criar-app';

describe('GET /health', () => {
  let app: INestApplication;

  beforeAll(async () => {
    ({ app } = await criarApp());
  });

  afterAll(async () => {
    await app.close();
  });

  it('responde 200', async () => {
    const res = await request(app.getHttpServer()).get('/health');
    expect(res.status).toBe(200);
  });

  it('segue o formato combinado em @pulsefit/contracts', async () => {
    const res = await request(app.getHttpServer()).get('/health');
    const parsed = healthResponseSchema.safeParse(res.body);
    expect(parsed.success, JSON.stringify(parsed.error?.issues)).toBe(true);
  });
});
