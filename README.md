# PulseFit

App de uma rede de academias: matrícula, planos, aulas com reserva, check-in e app instalável no celular (PWA).

Projeto de estudo full stack em TypeScript.

## Stack

| Parte                       | Tecnologias                                                   |
| --------------------------- | ------------------------------------------------------------- |
| Monorepo                    | pnpm workspaces, TypeScript                                   |
| API (`apps/api`)            | NestJS, Prisma, PostgreSQL, Redis                             |
| App (`apps/web`)            | React, Vite, Tailwind CSS, TanStack Query                     |
| Compartilhado (`packages/`) | `contracts` (schemas Zod), `domain` (regras de negócio puras) |
| Testes                      | Vitest, Testing Library, Supertest                            |
| Infra local                 | Docker Compose                                                |

## Estrutura

```
apps/
  api/          servidor (NestJS)
  web/          app (React + Vite)
packages/
  contracts/    formato dos dados trocados entre API e app
  domain/       regras de negócio, sem banco nem rede
```

## Como rodar

Pré-requisitos: Node 26, pnpm, Docker Desktop.

```bash
pnpm install
cp .env.example .env
pnpm infra:up     # liga Postgres e Redis
pnpm dev          # liga a API (porta 3000) e o app (porta 5173)
```

Abra http://localhost:5173.

Para ter dados de exemplo, rode `pnpm db:migrate` e depois `pnpm db:seed`.

### Usuários de teste (seed)

Senha de todos: `pulsefit123`

| Perfil    | E-mail                   |
| --------- | ------------------------ |
| Admin     | `admin@pulsefit.dev`     |
| Recepção  | `recepcao@pulsefit.dev`  |
| Instrutor | `instrutor@pulsefit.dev` |
| Aluno     | `aluno@pulsefit.dev`     |

## Comandos

| Comando                             | O que faz                       |
| ----------------------------------- | ------------------------------- |
| `pnpm dev`                          | Liga API e app                  |
| `pnpm dev:api` / `pnpm dev:web`     | Liga só um deles                |
| `pnpm test`                         | Roda todos os testes            |
| `pnpm typecheck`                    | Checa os tipos do TypeScript    |
| `pnpm format`                       | Formata o código                |
| `pnpm infra:up` / `pnpm infra:down` | Liga / desliga Postgres e Redis |
| `pnpm db:migrate`                   | Aplica as migrations no banco   |
| `pnpm db:seed`                      | Cria os dados de exemplo        |
| `pnpm db:studio`                    | Abre o Prisma Studio            |

## Decisões de negócio

### Dinheiro e arredondamento

- Todos os valores ficam em **centavos inteiros** (R$ 149,90 = `14990`), nunca em ponto flutuante.
- Cada etapa do cálculo arredonda para o centavo mais próximo, **meio para cima**
  (R$ 4,995 → R$ 5,00). A conta é feita só com inteiros (`porcento` em `packages/domain`).
- Os exemplos do desafio viram teste: anual no PIX em dia = **R$ 121,04**;
  boleto com 5 dias de atraso = **R$ 153,15**.

### Mensalidades

- Em dia: plano de 6 meses tem 8% de desconto e o de 12 meses tem 15%. No PIX, mais 5%
  **sobre o valor já descontado**.
- Atrasado: perde os descontos; multa de 2% e juros de 0,033% ao dia, ambos **sobre o valor
  original**. Os juros são calculados de uma vez (`original × 0,033% × dias`) e arredondados.
- Pagar no dia do vencimento, ou antes, conta como em dia. As datas são comparadas pelo
  calendário de Brasília (`America/Sao_Paulo`), sem hora.
- **Taxa de matrícula**: cobrada só na primeira assinatura do aluno, com o valor vigente no dia
  da contratação (tabela `ConfigValor`, com histórico de reajustes). Ela **não** tem desconto
  de plano, mas tem os 5% do PIX e paga multa e juros se atrasar.
- As mensalidades vencem no mesmo dia do mês da contratação. Se o mês não tiver esse dia
  (ex.: 31), vence no último dia do mês. A conta parte sempre do início, então o dia 31 volta
  a valer nos meses que têm 31.

### Assinaturas

- Uma assinatura nova nasce `PENDENTE` e vira `ATIVA` no primeiro pagamento.
- O aluno só pode ter uma assinatura em andamento (`PENDENTE`, `ATIVA` ou `SUSPENSA`).
- **Suspensão**: assinatura `ATIVA` ou `PENDENTE` com mensalidade aberta vencida há **mais de
  10 dias** (11 ou mais) vira `SUSPENSA`. Um trabalho agendado (BullMQ + Redis) roda todo dia
  às 3h de Brasília; o admin também pode disparar em `POST /financeiro/suspender-inadimplentes`.
  Ao pagar, a assinatura volta para `ATIVA`. Assinatura `CANCELADA` não recebe pagamento.
- Pagar a mesma mensalidade duas vezes ao mesmo tempo é bloqueado: a gravação só acontece se
  ela ainda estiver aberta, dentro de uma transação.

## Roteiro

- [x] M0 — Fundação do projeto
- [x] M1 — Modelagem e autenticação
- [x] M2 — Financeiro
- [ ] M3 — Aulas e reservas
- [ ] M4 — Front-end base
- [ ] M5 — Check-in
- [ ] M6 — PWA (app instalável e offline)
- [ ] M7 — Relatórios e polimento
