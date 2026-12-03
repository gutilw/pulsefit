-- CreateTable
CREATE TABLE "Endereco" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "unidadeId" UUID NOT NULL,
    "logradouro" TEXT NOT NULL,
    "numero" TEXT NOT NULL,
    "complemento" TEXT,
    "bairro" TEXT NOT NULL,
    "cep" CHAR(8) NOT NULL,

    CONSTRAINT "Endereco_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HorarioFuncionamento" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "unidadeId" UUID NOT NULL,
    "diaDaSemana" INTEGER NOT NULL,
    "abre" CHAR(5) NOT NULL,
    "fecha" CHAR(5) NOT NULL,

    CONSTRAINT "HorarioFuncionamento_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Endereco_unidadeId_key" ON "Endereco"("unidadeId");

-- CreateIndex
CREATE UNIQUE INDEX "HorarioFuncionamento_unidadeId_diaDaSemana_key" ON "HorarioFuncionamento"("unidadeId", "diaDaSemana");

-- AddForeignKey
ALTER TABLE "Endereco" ADD CONSTRAINT "Endereco_unidadeId_fkey" FOREIGN KEY ("unidadeId") REFERENCES "Unidade"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HorarioFuncionamento" ADD CONSTRAINT "HorarioFuncionamento_unidadeId_fkey" FOREIGN KEY ("unidadeId") REFERENCES "Unidade"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ===================================================================
-- Regras escritas à mão (o Prisma não sabe gerar)
-- ===================================================================

-- CEP: exatamente 8 dígitos
ALTER TABLE "Endereco" ADD CONSTRAINT "Endereco_cep_valido"
  CHECK ("cep" ~ '^[0-9]{8}$');

-- Dia da semana de 1 (segunda) a 7 (domingo); horários "HH:MM" válidos; abre antes de fechar
ALTER TABLE "HorarioFuncionamento" ADD CONSTRAINT "HorarioFuncionamento_valido"
  CHECK ("diaDaSemana" BETWEEN 1 AND 7
     AND "abre"  ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
     AND "fecha" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
     AND "abre" < "fecha");
