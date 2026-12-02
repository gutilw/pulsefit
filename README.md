# PulseFit

App de uma rede de academias: matrícula, planos, aulas com reserva, check-in e app instalável no celular (PWA).

Projeto de estudo full stack em TypeScript.

## Stack

| Parte                       | Tecnologias                                                   |
| --------------------------- | ------------------------------------------------------------- |
| Monorepo                    | pnpm workspaces, TypeScript                                   |
| API (`apps/api`)            | NestJS, Prisma, PostgreSQL, Redis                             |
| App (`apps/web`)            | React, Vite, Tailwind CSS, TanStack Query, TanStack Router    |
| Compartilhado (`packages/`) | `contracts` (schemas Zod), `domain` (regras de negócio puras) |
| Filas e jobs                | BullMQ + Redis                                                |
| Testes                      | Vitest, Testing Library, Supertest, Testcontainers            |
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

### Aulas

- Horários com fuso (`timestamptz`); dias e semanas são contados no calendário de Brasília
  (`-03:00`, o Brasil não tem mais horário de verão). A semana vai de segunda a domingo.
- **Conflito de horário** é barrado pelo próprio banco, com `EXCLUDE USING gist` sobre
  `tstzrange(inicio, fim)`: a mesma **sala** e o mesmo **instrutor** não podem ter aulas que se
  sobrepõem. Uma aula pode começar exatamente quando a outra termina. Aulas canceladas não contam.
  Isso vale mesmo com dois administradores criando aulas ao mesmo tempo.
- `CHECK` no banco: a aula termina depois de começar e `vagasOcupadas` fica entre 0 e `vagas`.
- O instrutor precisa dar a modalidade da aula, e as vagas não podem passar da capacidade da sala.
- **Aulas recorrentes** (`POST /aulas/serie`): dias da semana + hora + período. Todas as aulas
  ganham o mesmo `serieId` e são gravadas num único comando: se uma bater horário, nenhuma é
  criada. Limite de 200 aulas por série.

### Reservas e lista de espera

- O aluno reserva com até **7 dias** de antecedência, com assinatura `ATIVA`, sem bloqueio e
  dentro do limite semanal do plano (contam reservas confirmadas, na fila e presenças).
- Sem vaga, entra na **fila** (`ESPERA`). A ordem é a hora exata da reserva (`criadoEm` com
  microssegundos), sem guardar número de posição, que teria que ser renumerado.
- **Última vaga**: reservar e cancelar travam a linha da aula (`SELECT ... FOR UPDATE`) dentro de
  uma transação, como uma catraca: um de cada vez. Teste automatizado: 20 alunos ao mesmo tempo
  pela última vaga → 1 `CONFIRMADA` e 19 `ESPERA` com posições 1 a 19. Sem a trava, o teste falha.
- Uma reserva ativa por aluno em cada aula (regra `EXCLUDE` no banco).
- **Cancelar**: com 2h ou mais de antecedência é `CANCELADA`; com menos, conta como `FALTA`. Sair
  da fila é sempre sem penalidade. Quando quem tinha vaga sai, o primeiro da fila é promovido na
  mesma transação; sem fila, a vaga fica livre.
- **3 faltas em 30 dias** bloqueiam novas reservas por **7 dias** (`Aluno.bloqueadoAte`).
- **Falta sem check-in**: reserva `CONFIRMADA` de aula que já terminou vira `FALTA` (robô a cada
  15 min), contando para o bloqueio.
- Pendência ligada a outro marco: avisar por push quem foi promovido da fila (M6).

### Check-in

- **QR dinâmico com TOTP** (RFC 6238, HMAC-SHA1, 6 dígitos, janela de 30 s), o mesmo esquema dos
  apps autenticadores. Cada aluno tem um segredo (`GET /qr/meu-segredo`); o celular gera o código
  sozinho, até sem internet. O QR leva `idDoAluno.código`. A API aceita a janela atual e a anterior,
  para tolerar relógios um pouco diferentes. Um print de mais de ~1 minuto é recusado. Testado com
  os vetores oficiais da RFC.
- A recepção lê o QR pela câmera (`qr-scanner`, num worker) ou cola o código.
- **Regras** (`motivoParaRecusarCheckin`, no `domain`): assinatura `ATIVA`; plano com acesso a todas
  as unidades ou a unidade de origem da assinatura; unidade abaixo da capacidade.
- **Lotação nunca estoura**: o check-in trava a linha da unidade (`SELECT ... FOR UPDATE`).
  Teste: 5 alunos ao mesmo tempo com 2 lugares → entram 2.
- Um check-in aberto por aluno (regra `EXCLUDE` no banco): não dá para entrar duas vezes nem estar
  em duas unidades.
- **Presença**: a entrada confirma (`PRESENTE`) as reservas da mesma unidade cujas aulas começam em
  até 15 minutos ou já estão em andamento.
- **Lotação em tempo real** por SSE (`/unidades/:id/lotacao/stream`), só servidor → tela. Com várias
  cópias da API, os avisos passam pelo Redis (pub/sub). O app lê o SSE com `fetch` (o `EventSource`
  não manda o cabeçalho `Authorization`) e reconecta sozinho.
- **Saída automática**: quem fica mais de 3h sem registrar a saída sai sozinho (saída = entrada +
  3h), por um robô a cada 10 min.
- **Um relógio só**: entrada e saída usam o relógio do banco (`now()`). O Postgres no Docker roda
  dezenas de milissegundos adiantado em relação ao servidor; misturar os dois relógios fazia a saída
  ficar "antes" da entrada.

## O app (front-end)

Um só app para os quatro perfis. Depois do login, as abas mudam conforme o perfil:

| Perfil    | Telas                                                                                  |
| --------- | -------------------------------------------------------------------------------------- |
| Aluno     | Aulas (grade + reservar), Reservas (ver e cancelar), Meu QR, Plano (contratar e pagar) |
| Recepção  | Recepção (check-in pela câmera, lotação ao vivo, saída), Aulas                         |
| Admin     | Aulas, Recepção, Gerenciar (criar aula ou série recorrente)                            |
| Instrutor | Aulas (telas próprias no M7)                                                           |

Para testar a recepção num computador só: aluno numa janela normal e recepção numa janela anônima
(sessões separadas). Como a webcam não lê a própria tela, o "Meu QR" tem um botão "Copiar código"
que só existe em desenvolvimento (`import.meta.env.DEV`) e não vai para a versão final.

- **Sessão**: a pulseira de acesso (JWT de 15 min) fica só na memória do app, nunca no
  `localStorage`. A de renovação fica num cookie `httpOnly`, que o JavaScript não lê. Quando a de
  acesso vence, o app renova sozinho (uma renovação por vez) e repete o pedido. Recarregar a
  página não desloga.
- **Autorização**: esconder abas e proteger rotas no app é só conforto. Quem barra de verdade é a
  API, com `@Perfis(...)` em cada rota.
- **Regras compartilhadas**: o app usa o mesmo pacote `domain` da API. O "valor de hoje" da
  mensalidade e o aviso "cancelar agora conta como falta" são calculados no celular com as mesmas
  funções que o servidor usa.
- Datas e horas sempre no calendário de Brasília. Datas sem hora vindas do banco (vencimento,
  início do plano) são mostradas sem converter fuso, senão "voltariam" um dia.
- Toda tela tem estado de carregando, erro (com "Tentar de novo") e vazio. Formulários com
  `label`, mensagens com `role="alert"`/`role="status"`, foco visível e navegação por teclado.
- Testes das telas com Testing Library, abrindo o app inteiro (rotas e login) com a API simulada.

## Roteiro

- [x] M0 — Fundação do projeto
- [x] M1 — Modelagem e autenticação
- [x] M2 — Financeiro
- [x] M3 — Aulas e reservas
- [x] M4 — Front-end base
- [x] M5 — Check-in
- [ ] M6 — PWA (app instalável e offline)
- [ ] M7 — Relatórios e polimento
