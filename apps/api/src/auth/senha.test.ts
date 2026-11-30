import { describe, expect, it } from 'vitest';
import { conferirSenha, gerarHashSenha } from './senha';

describe('senha', () => {
  it('confere a senha certa', async () => {
    const hash = await gerarHashSenha('treino-pesado-123');
    expect(await conferirSenha('treino-pesado-123', hash)).toBe(true);
  });

  it('recusa a senha errada', async () => {
    const hash = await gerarHashSenha('treino-pesado-123');
    expect(await conferirSenha('treino-leve-123', hash)).toBe(false);
  });

  it('não guarda a senha em texto', async () => {
    const hash = await gerarHashSenha('treino-pesado-123');
    expect(hash).not.toContain('treino-pesado-123');
    expect(hash.startsWith('scrypt$')).toBe(true);
  });

  it('a mesma senha gera hashes diferentes (sal aleatório)', async () => {
    expect(await gerarHashSenha('abc12345')).not.toBe(await gerarHashSenha('abc12345'));
  });

  it('recusa um hash em formato estranho', async () => {
    expect(await conferirSenha('qualquer', 'texto-qualquer')).toBe(false);
  });
});
