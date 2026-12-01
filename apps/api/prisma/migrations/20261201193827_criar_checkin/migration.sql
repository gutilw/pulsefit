-- AlterTable
ALTER TABLE "Aluno" ADD COLUMN     "segredoQr" TEXT;

-- CreateTable
CREATE TABLE "Checkin" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "alunoId" UUID NOT NULL,
    "unidadeId" UUID NOT NULL,
    "entrada" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "saida" TIMESTAMPTZ(3),
    "saidaAutomatica" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "Checkin_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Checkin_unidadeId_saida_idx" ON "Checkin"("unidadeId", "saida");

-- CreateIndex
CREATE INDEX "Checkin_alunoId_entrada_idx" ON "Checkin"("alunoId", "entrada");

-- AddForeignKey
ALTER TABLE "Checkin" ADD CONSTRAINT "Checkin_alunoId_fkey" FOREIGN KEY ("alunoId") REFERENCES "Aluno"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Checkin" ADD CONSTRAINT "Checkin_unidadeId_fkey" FOREIGN KEY ("unidadeId") REFERENCES "Unidade"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ===================================================================
-- Regras escritas à mão (o Prisma não sabe gerar)
-- ===================================================================

-- O MESMO ALUNO não pode estar "dentro" (sem saída) de duas unidades ao mesmo tempo,
-- nem fazer check-in duas vezes seguidas sem sair.
ALTER TABLE "Checkin" ADD CONSTRAINT "Checkin_um_aberto_por_aluno"
  EXCLUDE USING btree ("alunoId" WITH =)
  WHERE ("saida" IS NULL);

-- A saída, quando existir, é depois da entrada
ALTER TABLE "Checkin" ADD CONSTRAINT "Checkin_saida_depois_da_entrada"
  CHECK ("saida" IS NULL OR "saida" >= "entrada");
