-- CreateTable
CREATE TABLE "Aula" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "modalidadeId" UUID NOT NULL,
    "instrutorId" UUID NOT NULL,
    "salaId" UUID NOT NULL,
    "serieId" UUID,
    "inicio" TIMESTAMPTZ(3) NOT NULL,
    "fim" TIMESTAMPTZ(3) NOT NULL,
    "vagas" INTEGER NOT NULL,
    "vagasOcupadas" INTEGER NOT NULL DEFAULT 0,
    "canceladaEm" TIMESTAMP(3),
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Aula_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Aula_inicio_idx" ON "Aula"("inicio");

-- AddForeignKey
ALTER TABLE "Aula" ADD CONSTRAINT "Aula_modalidadeId_fkey" FOREIGN KEY ("modalidadeId") REFERENCES "Modalidade"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Aula" ADD CONSTRAINT "Aula_instrutorId_fkey" FOREIGN KEY ("instrutorId") REFERENCES "Instrutor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Aula" ADD CONSTRAINT "Aula_salaId_fkey" FOREIGN KEY ("salaId") REFERENCES "Sala"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ===================================================================
-- Regras de horário (escritas à mão: o Prisma não sabe gerar estas)
-- ===================================================================

-- btree_gist deixa o índice GiST comparar ids (=) junto com intervalos de tempo (&&)
CREATE EXTENSION IF NOT EXISTS btree_gist;

-- A aula precisa terminar depois de começar
ALTER TABLE "Aula" ADD CONSTRAINT "Aula_fim_depois_do_inicio" CHECK ("fim" > "inicio");

-- Pelo menos 1 vaga, e as ocupadas ficam entre 0 e o total (nunca "estoura" a turma)
ALTER TABLE "Aula" ADD CONSTRAINT "Aula_vagas_validas"
  CHECK ("vagas" > 0 AND "vagasOcupadas" BETWEEN 0 AND "vagas");

-- A MESMA SALA não pode ter duas aulas (não canceladas) com horários que se sobrepõem.
-- tstzrange(inicio, fim) = o intervalo [inicio, fim); "&&" = "os intervalos se encostam por dentro".
-- Uma aula que começa exatamente quando a outra termina é permitida.
ALTER TABLE "Aula" ADD CONSTRAINT "Aula_sala_sem_conflito"
  EXCLUDE USING gist ("salaId" WITH =, tstzrange("inicio", "fim") WITH &&)
  WHERE ("canceladaEm" IS NULL);

-- O MESMO INSTRUTOR não pode dar duas aulas (não canceladas) ao mesmo tempo
ALTER TABLE "Aula" ADD CONSTRAINT "Aula_instrutor_sem_conflito"
  EXCLUDE USING gist ("instrutorId" WITH =, tstzrange("inicio", "fim") WITH &&)
  WHERE ("canceladaEm" IS NULL);
