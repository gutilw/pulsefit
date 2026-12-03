import type { INestApplication } from '@nestjs/common';
import { ROUTE_ARGS_METADATA } from '@nestjs/common/constants';
import { RouteParamtypes } from '@nestjs/common/enums/route-paramtypes.enum';
import { ModulesContainer } from '@nestjs/core';
import {
  DocumentBuilder,
  SwaggerModule,
  type OpenAPIObject,
  type OperationObject,
  type ParameterObject,
  type SchemaObject,
} from '@nestjs/swagger';
import type { Perfil } from '@pulsefit/contracts';
import { z, type ZodType } from 'zod';
import { CHAVE_PERFIS, CHAVE_PUBLICO } from '../auth/permissoes.decorators';
import { ZodValidationPipe } from '../common/zod-validation.pipe';

const DESCRICAO = `
API do **PulseFit**, rede de academias (desafio full stack).

**Como testar por aqui:**
1. \`POST /auth/login\` com \`{ "email": "admin@pulsefit.dev", "senha": "pulsefit123" }\`
   (usuários de teste: \`aluno@\`, \`instrutor@\`, \`recepcao@\` e \`admin@pulsefit.dev\`).
2. Copie o \`accessToken\` da resposta, clique em **Authorize** e cole.
3. A pulseira de acesso vale 15 minutos; a de renovação fica num cookie \`httpOnly\` e é
   trocada em \`POST /auth/refresh\`.

Cada rota diz quais **perfis** podem usá-la. Os dados de entrada são descritos a partir dos
mesmos contratos (Zod, pacote \`@pulsefit/contracts\`) que a API usa para validar.
`;

/** Um contrato Zod no formato que o Swagger entende (JSON Schema / OpenAPI 3.0) */
function paraSchema(schema: ZodType): SchemaObject {
  const json = z.toJSONSchema(schema, {
    io: 'input', // o que a pessoa ENVIA (antes das transformações)
    target: 'openapi-3.0',
    unrepresentable: 'any', // o que não dá para descrever vira "qualquer valor"
  }) as SchemaObject & { $schema?: string };
  delete json.$schema;
  return json;
}

interface ArgumentoDaRota {
  index: number;
  data?: string;
  pipes?: unknown[];
}

/** Os contratos Zod usados nos @Body() e @Query() de um método do controller */
function contratosDoMetodo(controller: object, metodo: string) {
  const argumentos: Record<string, ArgumentoDaRota> =
    Reflect.getMetadata(ROUTE_ARGS_METADATA, controller, metodo) ?? {};
  let corpo: ZodType | undefined;
  let consulta: ZodType | undefined;
  for (const [chave, argumento] of Object.entries(argumentos)) {
    const tipo = Number(chave.split(':')[0]);
    const pipe = argumento.pipes?.find((p) => p instanceof ZodValidationPipe) as
      ZodValidationPipe<unknown> | undefined;
    if (!pipe || argumento.data) continue; // @Query('x', ...) com nome o Swagger já descreve
    if (tipo === RouteParamtypes.BODY) corpo = pipe.schema;
    if (tipo === RouteParamtypes.QUERY) consulta = pipe.schema;
  }
  return { corpo, consulta };
}

/**
 * Completa o documento que o Nest gerou com o que ele não consegue ver sozinho:
 * - o corpo e os filtros de cada rota (lidos dos contratos Zod dos ZodValidationPipe)
 * - quem pode usar a rota (@Publico / @Perfis)
 * - um grupo (tag) por "assunto": o primeiro pedaço do caminho (/aulas, /fichas...)
 */
function completar(app: INestApplication, documento: OpenAPIObject) {
  const operacoes = new Map<string, OperationObject>();
  for (const [caminho, item] of Object.entries(documento.paths)) {
    for (const operacao of Object.values(item) as OperationObject[]) {
      if (!operacao?.operationId) continue;
      operacoes.set(operacao.operationId, operacao);
      operacao.tags = [caminho.split('/')[1] || 'geral'];
    }
  }

  for (const modulo of app.get(ModulesContainer).values()) {
    for (const { metatype } of modulo.controllers.values()) {
      if (!metatype || typeof metatype !== 'function') continue;
      const classe = metatype as new (...args: never[]) => object;
      for (const metodo of Object.getOwnPropertyNames(classe.prototype)) {
        const operacao = operacoes.get(`${classe.name}_${metodo}`);
        if (!operacao) continue;
        const handler = (classe.prototype as Record<string, object>)[metodo]!;

        const publico =
          Reflect.getMetadata(CHAVE_PUBLICO, handler) ?? Reflect.getMetadata(CHAVE_PUBLICO, classe);
        const perfis: Perfil[] | undefined =
          Reflect.getMetadata(CHAVE_PERFIS, handler) ?? Reflect.getMetadata(CHAVE_PERFIS, classe);
        if (publico) {
          operacao.security = []; // sem cadeado
          operacao.description = 'Pública: não precisa de login.';
        } else {
          operacao.description = perfis
            ? `Perfis: ${perfis.join(', ')}.`
            : 'Qualquer pessoa logada.';
        }

        const { corpo, consulta } = contratosDoMetodo(classe, metodo);
        if (corpo) {
          operacao.requestBody = {
            required: true,
            content: { 'application/json': { schema: paraSchema(corpo) } },
          };
        }
        if (consulta) {
          const schema = paraSchema(consulta);
          const obrigatorios = new Set(schema.required ?? []);
          const novos: ParameterObject[] = Object.entries(schema.properties ?? {}).map(
            ([nome, propriedade]) => ({
              name: nome,
              in: 'query',
              required: obrigatorios.has(nome),
              schema: propriedade as SchemaObject,
            }),
          );
          const nomes = new Set(novos.map((p) => p.name));
          operacao.parameters = [
            ...((operacao.parameters ?? []) as ParameterObject[]).filter(
              (p) => !(p.in === 'query' && nomes.has(p.name)),
            ),
            ...novos,
          ];
        }
      }
    }
  }
  return documento;
}

/**
 * 📘 DOCUMENTAÇÃO DA API (Swagger / OpenAPI):
 * - http://localhost:3000/docs       → página para ler e testar as rotas
 * - http://localhost:3000/docs-json  → o mesmo documento em JSON (para outras ferramentas)
 */
export function montarDocumentacao(app: INestApplication) {
  const config = new DocumentBuilder()
    .setTitle('PulseFit API')
    .setDescription(DESCRICAO)
    .setVersion('1.0')
    .addBearerAuth({ type: 'http', scheme: 'bearer', bearerFormat: 'JWT' })
    .addSecurityRequirements('bearer') // por padrão, toda rota pede login (as públicas tiram)
    .build();
  const documento = completar(app, SwaggerModule.createDocument(app, config));
  SwaggerModule.setup('docs', app, documento, {
    jsonDocumentUrl: 'docs-json',
    customSiteTitle: 'PulseFit API',
    swaggerOptions: { persistAuthorization: true, tagsSorter: 'alpha' },
  });
  return documento;
}
