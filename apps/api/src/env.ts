import path from 'node:path';

// Carrega o .env da raiz do projeto. Em produção/CI as variáveis já vêm do ambiente.
try {
  process.loadEnvFile(path.resolve(__dirname, '../../../.env'));
} catch {}
