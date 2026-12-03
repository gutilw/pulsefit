import type { INestApplication } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import { montarDocumentacao } from './docs/documentacao';

/** Configurações que valem tanto para o servidor de verdade quanto para os testes. */
export function configurarApp(app: INestApplication) {
  app.use(cookieParser());
  // Swagger em /docs (e o JSON em /docs-json)
  montarDocumentacao(app);
}
