import type { INestApplication } from '@nestjs/common';
import cookieParser from 'cookie-parser';

/** Configurações que valem tanto para o servidor de verdade quanto para os testes. */
export function configurarApp(app: INestApplication) {
  app.use(cookieParser());
}
