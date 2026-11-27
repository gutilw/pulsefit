import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

// O SWC é necessário porque o NestJS usa "decorators" (@Controller, @Get...)
export default defineConfig({
  plugins: [swc.vite({ module: { type: 'es6' } })],
  test: {
    include: ['src/**/*.test.ts', 'test/**/*.test.ts'],
  },
});
