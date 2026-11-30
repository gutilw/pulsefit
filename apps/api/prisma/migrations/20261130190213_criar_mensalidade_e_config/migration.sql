-- CreateEnum
CREATE TYPE "StatusMensalidade" AS ENUM ('ABERTA', 'PAGA', 'CANCELADA');

-- CreateTable
CREATE TABLE "Mensalidade" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "assinaturaId" UUID NOT NULL,
    "vencimento" DATE NOT NULL,
    "valorOriginalCentavos" INTEGER NOT NULL,
    "taxaMatricula" BOOLEAN NOT NULL DEFAULT false,
    "status" "StatusMensalidade" NOT NULL DEFAULT 'ABERTA',
    "pagoEm" TIMESTAMP(3),
    "descontoCentavos" INTEGER,
    "multaCentavos" INTEGER,
    "jurosCentavos" INTEGER,
    "valorPagoCentavos" INTEGER,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Mensalidade_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ConfigValor" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "chave" TEXT NOT NULL,
    "valorCentavos" INTEGER NOT NULL,
    "vigenteDesde" DATE NOT NULL,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ConfigValor_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Mensalidade_assinaturaId_idx" ON "Mensalidade"("assinaturaId");

-- CreateIndex
CREATE INDEX "Mensalidade_status_vencimento_idx" ON "Mensalidade"("status", "vencimento");

-- CreateIndex
CREATE UNIQUE INDEX "ConfigValor_chave_vigenteDesde_key" ON "ConfigValor"("chave", "vigenteDesde");

-- AddForeignKey
ALTER TABLE "Mensalidade" ADD CONSTRAINT "Mensalidade_assinaturaId_fkey" FOREIGN KEY ("assinaturaId") REFERENCES "Assinatura"("id") ON DELETE CASCADE ON UPDATE CASCADE;
