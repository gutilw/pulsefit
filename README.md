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
| PWA                         | vite-plugin-pwa (Workbox), IndexedDB (Dexie), Web Push        |
| Documentação da API         | OpenAPI / Swagger, gerado dos contratos Zod                   |
| Testes                      | Vitest, Testing Library, Supertest, Testcontainers            |
| Teste E2E                   | Playwright (Chromium, tela de celular)                        |
| Infra                       | Docker Compose (Postgres, Redis, API e app com Nginx)         |

## Estrutura

```
apps/
  api/          servidor (NestJS)
  web/          app (React + Vite)
  e2e/          teste de ponta a ponta (Playwright)
packages/
  contracts/    formato dos dados trocados entre API e app
  domain/       regras de negócio, sem banco nem rede
```

## Como rodar

### Tudo no Docker (um comando)

Pré-requisito: Docker Desktop.

```bash
docker compose up
```

| Endereço                   | O quê                              |
| -------------------------- | ---------------------------------- |
| http://localhost:8080      | O app (servido pelo Nginx)         |
| http://localhost:3000/docs | Documentação da API (Swagger)      |
| `localhost:5432` / `6379`  | Postgres e Redis, para ferramentas |

Ao ligar, a API aplica as migrations e cria os dados de exemplo sozinha. Para as notificações
push funcionarem, crie um `.env` (copie o `.env.example`) com as chaves VAPID.

### Para programar

Pré-requisitos: Node 26, pnpm, Docker Desktop.

```bash
pnpm install
cp .env.example .env
pnpm infra:up     # liga só Postgres e Redis
pnpm db:migrate   # cria as tabelas
pnpm db:seed      # dados de exemplo (inclui semanas de histórico para os relatórios)
pnpm dev          # liga a API (porta 3000) e o app (porta 5173)
```

Abra http://localhost:5173.

### Usuários de teste (seed)

Senha de todos: `pulsefit123`

| Perfil    | E-mail                                                                |
| --------- | --------------------------------------------------------------------- |
| Admin     | `admin@pulsefit.dev`                                                  |
| Recepção  | `recepcao@pulsefit.dev`                                               |
| Instrutor | `instrutor@pulsefit.dev`, `instrutor2@pulsefit.dev`                   |
| Aluno     | `aluno@pulsefit.dev` (com ficha de treino e histórico de treinos)     |
| Alunos    | `historico01@pulsefit.dev` a `historico20@` (01 a 03 estão suspensos) |

## Comandos

| Comando                             | O que faz                                                        |
| ----------------------------------- | ---------------------------------------------------------------- |
| `pnpm dev`                          | Liga API e app                                                   |
| `pnpm dev:api` / `pnpm dev:web`     | Liga só um deles                                                 |
| `pnpm test`                         | Roda todos os testes                                             |
| `pnpm test:cobertura`               | Os testes medindo a cobertura (relatório em `coverage/`)         |
| `pnpm e2e`                          | Teste E2E (sobe banco, API e app próprios, nas portas 3100/5199) |
| `pnpm e2e:ver`                      | O mesmo, assistindo pela interface do Playwright                 |
| `pnpm typecheck`                    | Checa os tipos do TypeScript                                     |
| `pnpm format`                       | Formata o código                                                 |
| `pnpm infra:up` / `pnpm infra:down` | Liga / desliga Postgres e Redis                                  |
| `pnpm db:migrate`                   | Aplica as migrations no banco                                    |
| `pnpm db:seed`                      | Cria os dados de exemplo                                         |
| `pnpm db:studio`                    | Abre o Prisma Studio                                             |

## Documentação da API

Com a API ligada, abra **http://localhost:3000/docs** (o JSON OpenAPI fica em `/docs-json`).
Cada rota mostra quem pode usá-la (perfis), o corpo e os filtros. Esses dados são lidos
automaticamente dos mesmos contratos Zod que a API usa para validar, então a documentação não
fica desatualizada. Para testar: `POST /auth/login`, copie o `accessToken` e cole em
**Authorize**.

## Modelo de dados

Diagrama ER (o GitHub desenha a partir do texto). Os tipos e as regras completas estão em
`apps/api/prisma/schema.prisma`; as regras que o Prisma não expressa (sem conflito de sala e de
instrutor, um check-in aberto por aluno, CHECKs de valores) estão escritas à mão nas migrations.

```mermaid
erDiagram
    Usuario ||--o| Aluno : "é"
    Usuario ||--o| Instrutor : "é"
    Usuario ||--o{ Sessao : "tem"
    Usuario ||--o{ InscricaoPush : "recebe push em"

    Plano ||--o{ Assinatura : ""
    Aluno ||--o{ Assinatura : "contrata"
    Unidade ||--o{ Assinatura : "de origem"
    Assinatura ||--o{ Mensalidade : "gera"

    Unidade ||--o{ Sala : "tem"
    Modalidade }o--o{ Instrutor : "pode dar"
    Modalidade ||--o{ Aula : ""
    Instrutor ||--o{ Aula : "dá"
    Sala ||--o{ Aula : "acontece em"
    Aula ||--o{ Reserva : ""
    Aluno ||--o{ Reserva : "faz"

    Aluno ||--o{ Checkin : "entra"
    Unidade ||--o{ Checkin : ""

    Aluno ||--o{ FichaTreino : "treina com"
    Instrutor ||--o{ FichaTreino : "monta"
    FichaTreino ||--|{ FichaVersao : "versões (imutáveis)"
    FichaVersao ||--|{ ItemFicha : "exercícios"
    Exercicio ||--o{ ItemFicha : ""
    Aluno ||--o{ ExecucaoTreino : "registra"
    FichaVersao ||--o{ ExecucaoTreino : "feito na versão"
    ExecucaoTreino ||--|{ SerieExecutada : "séries"
    ItemFicha ||--o{ SerieExecutada : ""

    Usuario {
        uuid id PK
        string email UK
        enum perfil "ADMIN, RECEPCAO, INSTRUTOR, ALUNO"
    }
    Aluno {
        uuid id PK
        uuid usuarioId FK
        string cpf UK
        date nascimento
        datetime bloqueadoAte "3 faltas em 30 dias"
        string segredoQr "TOTP do QR"
    }
    Plano {
        uuid id PK
        int valorMensalCentavos
        int duracaoMeses "1, 6 ou 12"
        int limiteAulasSemana "vazio = ilimitado"
        bool acessoTodasUnidades
    }
    Assinatura {
        uuid id PK
        enum status "PENDENTE, ATIVA, SUSPENSA, CANCELADA"
        enum formaPagamento "PIX, BOLETO, CARTAO"
        date inicio
        date fim
    }
    Mensalidade {
        uuid id PK
        date vencimento
        int valorOriginalCentavos
        enum status "ABERTA, PAGA, CANCELADA"
        int valorPagoCentavos
    }
    ConfigValor {
        string chave "ex.: TAXA_MATRICULA"
        int valorCentavos
        date vigenteDesde
    }
    Unidade {
        uuid id PK
        string nome
        int capacidadeMaxima
    }
    Aula {
        uuid id PK
        timestamptz inicio
        timestamptz fim
        int vagas
        int vagasOcupadas
        uuid serieId "aulas recorrentes"
    }
    Reserva {
        uuid id PK
        enum status "CONFIRMADA, ESPERA, CANCELADA, PRESENTE, FALTA"
        timestamptz criadoEm "ordem da fila"
    }
    Checkin {
        uuid id PK
        timestamptz entrada
        timestamptz saida
        bool saidaAutomatica
    }
    FichaVersao {
        uuid id PK
        int numero UK "por ficha"
        date validaAte
    }
    ItemFicha {
        uuid id PK
        int ordem
        int series
        int repeticoes
        float cargaKg
        int descansoSegundos
    }
    ExecucaoTreino {
        uuid id PK
        uuid clientId UK "criado no celular"
        timestamptz feitoEm
        timestamptz recebidoEm
    }
    SerieExecutada {
        int numero
        int repeticoes
        float cargaKg
    }
    InscricaoPush {
        uuid id PK
        string endpoint UK "um por aparelho"
    }
```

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
- **Geração das mensalidades**: todas são criadas de uma vez, na contratação, para a duração
  inteira do plano (1, 6 ou 12), já com o vencimento de cada mês. Assim o aluno vê o
  cronograma completo e a taxa de matrícula fica presa ao valor do dia. Os robôs diários cuidam
  do resto: suspensão por atraso (3h) e lembrete de vencimento (9h).
- **Reajuste da taxa de matrícula**: pela aba Cadastros (`POST /financeiro/valores`), sempre de
  hoje em diante e numa linha nova; nada do passado muda.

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
- Quem é promovido da fila recebe uma notificação push ("Saiu sua vaga!"), veja [Notificações push](#notificações-push).

### Unidades

- Endereço numa tabela própria (`Endereco`, um para um com a unidade). Cidade e estado ficam na
  própria `Unidade`, onde já eram usados em todo o sistema, em vez de duplicar.
- Horário de funcionamento: uma linha por dia da semana (`HorarioFuncionamento`); dia sem linha =
  fechada. O banco confere CEP com 8 dígitos, dia de 1 a 7 e "abre antes de fechar". A tela
  "Nossas unidades" mostra "Aberta agora" pelo relógio de Brasília (`estaAberta`, no `domain`).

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

| Perfil    | Telas                                                                                                                  |
| --------- | ---------------------------------------------------------------------------------------------------------------------- |
| Aluno     | Aulas, Reservas, Treino (ficha de hoje, funciona offline; "Minha evolução" com o gráfico de carga), Meu QR, Plano      |
| Recepção  | Recepção (check-in pela câmera, lotação ao vivo, saída), Aulas, Novo aluno (cadastro no balcão)                        |
| Admin     | Aulas, Recepção, Gerenciar (criar aula ou série recorrente), Relatórios, Cadastros (unidade, plano, taxa de matrícula) |
| Instrutor | Aulas, Turmas (as aulas dele e os alunos inscritos, com a fila), Fichas (montar e editar a ficha de cada aluno)        |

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

## PWA: instalável e offline

O app é um PWA (`vite-plugin-pwa` no modo `injectManifest`): o Service Worker é nosso, em
`apps/web/src/sw.ts`, escrito com Workbox.

- **Instalável**: `manifest.webmanifest` com nome, cores, `display: standalone`, ícones (inclusive
  _maskable_, gerados de `public/icone.svg` com `pnpm --filter @pulsefit/web gerar-icones`) e
  atalhos "Meu QR" e "Treino de hoje" (segurar o ícone do app).
- **Versão nova**: quando o Service Worker muda, aparece "Nova versão disponível" com **Atualizar** e
  **Depois**. Nada é trocado sem a pessoa aceitar, para não recarregar no meio de um treino ou de um
  check-in. O app também procura versão nova a cada hora.
- **Indicadores**: faixa "Você está offline" (eventos `online`/`offline`) e, para o aluno, quantos
  treinos ainda estão esperando internet. Os recusados pela API aparecem com o motivo.

### Estratégias de cache

Cada tipo de dado tem a estratégia que combina com o quanto ele pode estar velho:

| Recurso                                   | Estratégia                                    | Por quê                                                                                                                                               |
| ----------------------------------------- | --------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| JS, CSS, ícones, fontes, `index.html`     | **Precache** (cache-first)                    | Mudam só quando sai uma versão nova, e aí a lista inteira é trocada de uma vez (cada arquivo tem um hash). Abre na hora e funciona sem internet.      |
| Navegação (`/aulas`, `/treino`...)        | App shell (`index.html` do precache)          | É um SPA: qualquer endereço abre o mesmo esqueleto, que funciona offline. `/api/*` nunca é tratado como tela.                                         |
| Grade de aulas (`GET /api/aulas`)         | **Stale-while-revalidate** (20 itens, 7 dias) | Mostrar a grade de ontem na hora é melhor que uma tela vazia; em paralelo busca a nova. A vaga em si é sempre conferida pela API na hora de reservar. |
| Fichas de treino e treinos feitos         | **IndexedDB + fila de sincronização**         | Precisam funcionar 100% offline e o aluno escreve dados. Cache HTTP não guarda escrita; o IndexedDB guarda.                                           |
| Pagamentos, check-in, login, resto da API | **Network-only**                              | Dado sensível ou que muda a todo momento (status da mensalidade, lotação, sessão) nunca pode vir velho do cache.                                      |
| Sem rede e sem cache                      | Página `offline.html`                         | Uma explicação amigável no lugar da tela de erro do navegador.                                                                                        |

Em desenvolvimento (`pnpm dev`) o Service Worker fica desligado, para o cache não confundir quem
está programando. Para testar o PWA de verdade:

```bash
pnpm --filter @pulsefit/web build
pnpm --filter @pulsefit/web preview   # http://localhost:4173 (com a API rodando na 3000)
```

### Treinos offline

1. Com internet, as fichas do aluno (`GET /fichas/minhas`) são guardadas no **IndexedDB** (Dexie,
   `apps/web/src/offline`). Sem internet, ou com a API fora do ar (5xx), a tela usa essa cópia e
   avisa que ela veio do aparelho.
2. Ao concluir o treino, ele é **guardado primeiro** no IndexedDB, numa fila, e só depois enviado.
   Se o envio falhar no meio, nada se perde.
3. A fila é enviada por **Background Sync** (Chrome e Android: o navegador acorda o Service Worker
   quando a internet volta, mesmo com o app fechado). Lá não existe a pulseira de acesso, que vive
   na memória da tela; o Service Worker pega uma nova com o cookie de renovação.
4. **Plano B**, para navegadores sem Background Sync (Firefox, Safari) e como reforço nos outros: a
   tela envia a fila ao abrir o app, quando a internet volta e quando o app volta para a frente.
5. `POST /execucoes/sync` recebe lotes de até 50 treinos e responde **um resultado por treino**:
   `SALVA` e `JA_EXISTIA` saem da fila; `REJEITADA` (ex.: ficha de outra pessoa, série repetida,
   data no futuro) fica guardada com o motivo para o aluno ver, porque reenviar não adianta. Um
   treino ruim não trava os outros.

### Conflitos offline: nenhum dado se perde

O caso difícil: o aluno abre a ficha, fica sem internet e treina; enquanto isso, o instrutor muda a
ficha. Quando o treino chega, a ficha "atual" já é outra.

- **Fichas versionadas e imutáveis.** Editar uma ficha **não altera nada**: cria a versão seguinte
  (`FichaVersao` 1, 2, 3...). Os itens de uma versão nunca mudam e nunca são apagados.
- **O treino diz de qual versão ele é.** Cada execução guarda a `versaoId` que o aluno tinha no
  celular, e cada série aponta para o item daquela versão. O treino feito na versão 1 entra como
  versão 1, mesmo que a 2 já exista. Não há "mesclar" nem "o último vence": os dois registros são
  verdadeiros e continuam no banco.
- **Sem duplicar (idempotência).** O `clientId` de cada treino é criado no celular e é `@unique` no
  banco. Se o mesmo treino chegar duas vezes (a resposta se perdeu e o celular reenviou, ou o
  Background Sync e a tela enviaram juntos), a segunda vez responde `JA_EXISTIA`. Se as duas
  chegarem no mesmo instante, o `@unique` deixa só uma entrar e a outra vira `JA_EXISTIA`.
- **Duas edições ao mesmo tempo.** Criar versão trava a linha da ficha (`SELECT ... FOR UPDATE`): se
  dois instrutores salvarem juntos, viram as versões 2 e 3, nunca duas "versão 2".
- **Quando foi feito e quando chegou.** `feitoEm` é o relógio do celular (quando o aluno treinou) e
  `recebidoEm` é o do banco (quando chegou). Um treino com data no futuro (mais de 5 minutos de
  tolerância) é recusado.
- **Celular compartilhado.** A fila e as fichas guardadas são separadas por pessoa: se outra pessoa
  entrar no mesmo aparelho, os treinos de cada uma vão com a conta certa.

Testes: `apps/api/test/execucoes.test.ts` (conflito com versão nova, reenvio, envio simultâneo,
lote misto) e `apps/api/test/fichas.test.ts` (versões e edição simultânea); no app,
`fila-offline.test.ts`, `fichas-offline.test.tsx` e `treino.test.tsx` (inclusive concluir sem
internet).

### Lighthouse

Medido na versão final (`build` + `preview`), celular simulado, tela de login (Lighthouse 12):

| Performance | Acessibilidade | Boas práticas |
| ----------- | -------------- | ------------- |
| 98          | 100            | 96            |

- A acessibilidade subiu de 91 para 100 escurecendo o verde dos botões (`green-600` → `green-700`):
  texto branco precisa de contraste de pelo menos 4,5:1.
- O que segura "Boas práticas" em 96 é um 401 no console: ao abrir, o app pergunta à API se já
  existe uma sessão (`POST /auth/refresh`); na tela de login a resposta esperada é "não". É o
  comportamento correto, então ficou assim.
- As telas logadas não entram na medição automática (precisam de login); elas usam os mesmos
  componentes e cores.

### Notificações push

Web Push com chaves **VAPID** (biblioteca `web-push`). Gere um par com
`npx web-push generate-vapid-keys` e coloque em `VAPID_PUBLIC_KEY` e `VAPID_PRIVATE_KEY` no `.env`.
A chave pública vai para o navegador; a privada nunca sai do servidor. Sem as chaves, o envio fica
desligado (é assim nos testes e no CI) e o resto da API funciona normalmente.

| Aviso                   | Quando                                                                     | Abre     |
| ----------------------- | -------------------------------------------------------------------------- | -------- |
| 🎉 Saiu sua vaga!       | Alguém com vaga cancelou e o 1º da lista de espera foi promovido           | Reservas |
| ⏰ Aula daqui a ~1h     | Robô a cada 10 min: reservas confirmadas de aulas que começam em 30–60 min | Meu QR   |
| 💳 Mensalidade vencendo | Robô todo dia às 9h: mensalidades em aberto que vencem hoje ou amanhã      | Plano    |

- **Permissão no momento certo**: o app nunca pede ao abrir. Na tela de Reservas, para quem tem
  reservas, aparece um convite explicando o que a pessoa ganha; a janelinha do navegador só abre
  depois do clique em "Ativar". "Agora não" fica guardado no aparelho e o convite não insiste.
- **Um endereço por aparelho** (`InscricaoPush.endpoint` único): reinscrever atualiza em vez de
  duplicar; se outra pessoa entrar no mesmo celular, o aparelho passa a ser dela. Endereços que o
  serviço de push responde como expirados (404/410) são apagados sozinhos.
- **Push nunca derruba a operação principal**: se o envio falhar, a reserva, o cancelamento ou o
  pagamento continuam valendo. O aviso de vaga sai **depois** da transação gravada (fora dela, para
  não segurar a trava da aula enquanto a mensagem viaja pela internet).
- **Sem lembrete repetido**: antes de enviar, o robô carimba `lembreteEnviadoEm` com um
  `updateMany` que só pega se o campo estiver vazio. Com duas cópias da API rodando o robô juntas,
  só uma consegue carimbar e enviar.
- No celular, o Service Worker mostra a notificação mesmo com o app fechado; tocar nela abre o app
  na tela do aviso. `POST /push/teste` manda uma notificação de teste para a própria pessoa.

## Relatórios

Tela **Relatórios** do admin e **Minha evolução** do aluno. As contas são feitas pelo banco
(`GROUP BY`, `count`, `avg`, `DISTINCT ON`, em SQL escrito à mão com `$queryRaw`), não trazendo
milhares de linhas para o servidor. Datas e horas sempre no calendário de Brasília
(`AT TIME ZONE 'America/Sao_Paulo'`): um check-in às 23h30 de segunda conta na segunda.

| Relatório                   | Rota                             | Como é calculado                                                                                             |
| --------------------------- | -------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Horários de pico (heatmap)  | `GET /relatorios/picos`          | Check-ins por dia da semana × hora, de uma unidade, nas últimas N semanas                                    |
| Modalidades mais procuradas | `GET /relatorios/modalidades`    | Reservas (com vaga ou na fila, sem canceladas) das aulas do período                                          |
| Ocupação das aulas          | `GET /relatorios/ocupacao`       | Média de (vagas ocupadas ÷ vagas) das aulas que já aconteceram, por modalidade e por instrutor               |
| Inadimplência               | `GET /relatorios/inadimplencia`  | Soma das mensalidades em aberto já vencidas; % de alunos suspensos entre os com assinatura ativa ou suspensa |
| Evolução de carga           | `GET /relatorios/evolucao-carga` | Maior carga de cada dia de treino num exercício, juntando todas as versões da ficha                          |

- O aluno só vê a própria evolução: mesmo que mande o `alunoId` de outra pessoa, a API usa o dele.
- Os gráficos (mapa de calor, barras e linha) são componentes próprios em SVG/HTML, sem
  biblioteca de gráficos, e cada um tem uma tabela com os mesmos números para leitores de tela.
- O seed cria semanas de histórico (check-ins, aulas passadas com fila, treinos) para os
  relatórios terem o que mostrar.

## Testes

| Onde                 | Ferramentas                                          | O que cobre                                                                                                                                                                                                                                                          |
| -------------------- | ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/domain`    | Vitest                                               | Regras puras: mensalidade (descontos, multa, juros, arredondamento), recorrência, faltas, QR...                                                                                                                                                                      |
| `packages/contracts` | Vitest                                               | Validação dos dados de entrada                                                                                                                                                                                                                                       |
| `apps/api`           | Vitest, Supertest, Testcontainers (Postgres e Redis) | Cada rota com o banco de verdade: concorrência na última vaga, fila, sync offline, push, relatórios; os robôs agendados num Redis de verdade                                                                                                                         |
| `apps/web`           | Vitest, Testing Library                              | Telas com a API simulada, fila offline (IndexedDB), gráficos, abrir o app sem internet                                                                                                                                                                               |
| `apps/e2e`           | Playwright                                           | Navegador de verdade com API e banco reais: (1) login → reservar aula → gerar QR; (2) **PWA offline**: o Service Worker abre o app sem internet, o treino fica guardado e sincroniza quando a internet volta; (3) recepção lê o QR do aluno e a lotação sobe ao vivo |

O CI (GitHub Actions) roda formatação, tipos e todos os testes a cada push, e o E2E num segundo
trabalho, com Postgres e Redis de verdade.

**Cobertura** (`pnpm test:cobertura`; relatório em HTML na pasta `coverage/` de cada pacote):
`domain` 100% das linhas · `api` ~92% · `web` ~88%. O que fica de fora de propósito: os arquivos
que só ligam o sistema (`main.ts`, `env.ts`), o leitor de câmera (testado à mão; o check-in é
testado colando o código do QR) e o Service Worker, que o Vitest não consegue rodar, mas que o
E2E offline exercita num navegador de verdade. Os contratos (`contracts`) aparecem com ~45% na
medição do próprio pacote porque são usados principalmente pelos testes da API e do app.

O E2E já encontrou um bug real: abrir o app **sem internet** levava para a tela de login. Agora
o aparelho lembra quem estava logado (só nome, e-mail e perfil; a pulseira de acesso continua só
na memória) e o app abre direto, em modo offline.

## O app no celular

PWA instalado num iPhone (aberto por um link HTTPS temporário), recebendo push e funcionando
sem internet:

| Instalado                                                                                                  | Aberto pelo ícone                                                                                              | Recebendo push                                                                                     | Sem internet                                                                                                        |
| ---------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| <img src="docs/celular/1-app-instalado.png" width="190" alt="Ícone do PulseFit na tela inicial do iPhone"> | <img src="docs/celular/2-aberto-pelo-icone.png" width="190" alt="App aberto em tela cheia, na grade de aulas"> | <img src="docs/celular/3-notificacao-push.png" width="190" alt="Notificação do PulseFit chegando"> | <img src="docs/celular/4-offline.png" width="190" alt="Modo avião: aviso de offline e 1 treino esperando internet"> |

Para testar no seu celular: `pnpm --filter @pulsefit/web build` e
`pnpm --filter @pulsefit/web preview` (com a API ligada) e, noutro terminal,
`npx cloudflared tunnel --url http://localhost:4173` (no PowerShell, `npx.cmd`). Abra o link
`https://...trycloudflare.com` no celular: o navegador só deixa instalar e receber push em HTTPS.
No iPhone, instale pelo Safari (Compartilhar → Adicionar à Tela de Início) e abra pelo ícone; as
notificações só funcionam assim.

## Roteiro

- [x] M0 — Fundação do projeto
- [x] M1 — Modelagem e autenticação
- [x] M2 — Financeiro
- [x] M3 — Aulas e reservas
- [x] M4 — Front-end base
- [x] M5 — Check-in
- [x] M6 — PWA (app instalável, offline, sincronização e push)
- [x] M7 — Relatórios e polimento (Swagger, E2E, Docker, turmas, cadastros, unidades)
