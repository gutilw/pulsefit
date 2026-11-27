import { describe, expect, it } from 'vitest';
import { healthResponseSchema } from './health.ts';

describe('healthResponseSchema', () => {
  it('aceita uma resposta válida', () => {
    const r = healthResponseSchema.safeParse({ status: 'ok', timestamp: new Date().toISOString() });
    expect(r.success).toBe(true);
  });

  it('rejeita status diferente de ok', () => {
    const r = healthResponseSchema.safeParse({
      status: 'down',
      timestamp: new Date().toISOString(),
    });
    expect(r.success).toBe(false);
  });
});
