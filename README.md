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

## Comandos

| Comando                             | O que faz                       |
| ----------------------------------- | ------------------------------- |
| `pnpm dev`                          | Liga API e app                  |
| `pnpm dev:api` / `pnpm dev:web`     | Liga só um deles                |
| `pnpm test`                         | Roda todos os testes            |
| `pnpm typecheck`                    | Checa os tipos do TypeScript    |
| `pnpm format`                       | Formata o código                |
| `pnpm infra:up` / `pnpm infra:down` | Liga / desliga Postgres e Redis |

## Roteiro

- [x] M0 — Fundação do projeto
- [ ] M1 — Modelagem e autenticação
- [ ] M2 — Financeiro
- [ ] M3 — Aulas e reservas
- [ ] M4 — Front-end base
- [ ] M5 — Check-in
- [ ] M6 — PWA (app instalável e offline)
- [ ] M7 — Relatórios e polimento
