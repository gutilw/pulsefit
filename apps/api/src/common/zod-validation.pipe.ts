import { BadRequestException, type PipeTransform } from '@nestjs/common';
import { z, type ZodType } from 'zod';

/**
 * "Porteiro" dos dados: confere o que chegou na requisição usando um schema do @pulsefit/contracts.
 * Se estiver errado, responde 400 com a lista de problemas. Se estiver certo, entrega os dados limpos.
 *
 * Uso: @Body(new ZodValidationPipe(algumSchema)) dados: AlgumTipo
 */
export class ZodValidationPipe<T> implements PipeTransform<unknown, T> {
  // público (readonly): a documentação Swagger lê este contrato para descrever a rota
  constructor(readonly schema: ZodType<T>) {}

  transform(valor: unknown): T {
    const resultado = this.schema.safeParse(valor);
    if (!resultado.success) {
      throw new BadRequestException({
        message: 'Dados inválidos',
        erros: z.flattenError(resultado.error).fieldErrors,
      });
    }
    return resultado.data;
  }
}
