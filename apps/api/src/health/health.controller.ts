import { Controller, Get } from '@nestjs/common';
import type { HealthResponse } from '@pulsefit/contracts';

@Controller('health') // ← 1. qual é o nome do balcão (o endereço)?
export class HealthController {
  @Get()
  verificar(): HealthResponse {
    return {
      status: 'ok', // ← 2. o que o balcão responde quando está tudo bem?
      timestamp: new Date().toISOString(), // ← 3. a data/hora de agora, em texto
    };
  }
}
