-- CreateTable
CREATE TABLE "Exercicio" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "nome" TEXT NOT NULL,
    "grupoMuscular" TEXT NOT NULL,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Exercicio_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FichaTreino" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "alunoId" UUID NOT NULL,
    "instrutorId" UUID NOT NULL,
    "nome" TEXT NOT NULL,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FichaTreino_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FichaVersao" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "fichaId" UUID NOT NULL,
    "numero" INTEGER NOT NULL,
    "validaAte" DATE NOT NULL,
    "observacoes" TEXT,
    "criadoEm" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FichaVersao_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ItemFicha" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "versaoId" UUID NOT NULL,
    "exercicioId" UUID NOT NULL,
    "ordem" INTEGER NOT NULL,
    "series" INTEGER NOT NULL,
    "repeticoes" INTEGER NOT NULL,
    "cargaKg" DOUBLE PRECISION,
    "descansoSegundos" INTEGER NOT NULL,
    "observacoes" TEXT,

    CONSTRAINT "ItemFicha_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExecucaoTreino" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "clientId" UUID NOT NULL,
    "alunoId" UUID NOT NULL,
    "versaoId" UUID NOT NULL,
    "feitoEm" TIMESTAMPTZ(3) NOT NULL,
    "recebidoEm" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ExecucaoTreino_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SerieExecutada" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "execucaoId" UUID NOT NULL,
    "itemId" UUID NOT NULL,
    "numero" INTEGER NOT NULL,
    "repeticoes" INTEGER NOT NULL,
    "cargaKg" DOUBLE PRECISION NOT NULL,

    CONSTRAINT "SerieExecutada_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Exercicio_nome_key" ON "Exercicio"("nome");

-- CreateIndex
CREATE INDEX "FichaTreino_alunoId_idx" ON "FichaTreino"("alunoId");

-- CreateIndex
CREATE UNIQUE INDEX "FichaVersao_fichaId_numero_key" ON "FichaVersao"("fichaId", "numero");

-- CreateIndex
CREATE UNIQUE INDEX "ItemFicha_versaoId_ordem_key" ON "ItemFicha"("versaoId", "ordem");

-- CreateIndex
CREATE UNIQUE INDEX "ExecucaoTreino_clientId_key" ON "ExecucaoTreino"("clientId");

-- CreateIndex
CREATE INDEX "ExecucaoTreino_alunoId_feitoEm_idx" ON "ExecucaoTreino"("alunoId", "feitoEm");

-- CreateIndex
CREATE UNIQUE INDEX "SerieExecutada_execucaoId_itemId_numero_key" ON "SerieExecutada"("execucaoId", "itemId", "numero");

-- AddForeignKey
ALTER TABLE "FichaTreino" ADD CONSTRAINT "FichaTreino_alunoId_fkey" FOREIGN KEY ("alunoId") REFERENCES "Aluno"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FichaTreino" ADD CONSTRAINT "FichaTreino_instrutorId_fkey" FOREIGN KEY ("instrutorId") REFERENCES "Instrutor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FichaVersao" ADD CONSTRAINT "FichaVersao_fichaId_fkey" FOREIGN KEY ("fichaId") REFERENCES "FichaTreino"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ItemFicha" ADD CONSTRAINT "ItemFicha_versaoId_fkey" FOREIGN KEY ("versaoId") REFERENCES "FichaVersao"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ItemFicha" ADD CONSTRAINT "ItemFicha_exercicioId_fkey" FOREIGN KEY ("exercicioId") REFERENCES "Exercicio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExecucaoTreino" ADD CONSTRAINT "ExecucaoTreino_alunoId_fkey" FOREIGN KEY ("alunoId") REFERENCES "Aluno"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExecucaoTreino" ADD CONSTRAINT "ExecucaoTreino_versaoId_fkey" FOREIGN KEY ("versaoId") REFERENCES "FichaVersao"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SerieExecutada" ADD CONSTRAINT "SerieExecutada_execucaoId_fkey" FOREIGN KEY ("execucaoId") REFERENCES "ExecucaoTreino"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SerieExecutada" ADD CONSTRAINT "SerieExecutada_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "ItemFicha"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ===================================================================
-- Regras escritas à mão (o Prisma não sabe gerar)
-- ===================================================================

-- Versões numeradas a partir de 1
ALTER TABLE "FichaVersao" ADD CONSTRAINT "FichaVersao_numero_positivo"
  CHECK ("numero" >= 1);

-- Itens da ficha: números que fazem sentido
ALTER TABLE "ItemFicha" ADD CONSTRAINT "ItemFicha_valores_validos"
  CHECK ("ordem" >= 1
     AND "series" BETWEEN 1 AND 20
     AND "repeticoes" BETWEEN 1 AND 100
     AND ("cargaKg" IS NULL OR "cargaKg" >= 0)
     AND "descansoSegundos" BETWEEN 0 AND 600);

-- Séries feitas pelo aluno: repetições e carga não negativas (0 repetições = tentou e não conseguiu)
ALTER TABLE "SerieExecutada" ADD CONSTRAINT "SerieExecutada_valores_validos"
  CHECK ("numero" >= 1
     AND "repeticoes" BETWEEN 0 AND 100
     AND "cargaKg" >= 0);
