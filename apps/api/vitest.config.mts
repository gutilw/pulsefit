import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

// O SWC é necessário porque o NestJS usa "decorators" (@Controller, @Get...)
export default defineConfig({
  plugins: [swc.vite({ module: { type: 'es6' } })],
  test: {
    include: ['src/**/*.test.ts', 'test/**/*.test.ts'],
    globalSetup: ['./test/global-setup.ts'],
    // Os robôs agendados (BullMQ) ficam desligados nos testes
    env: { DESATIVAR_JOBS: '1' },
    hookTimeout: 120_000,
    // Os testes usam o mesmo banco; rodar um arquivo por vez evita um apagar dados do outro.
    fileParallelism: false,
  },
});
