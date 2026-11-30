-- CreateEnum
CREATE TYPE "StatusReserva" AS ENUM ('CONFIRMADA', 'ESPERA', 'CANCELADA', 'PRESENTE', 'FALTA');

-- AlterTable
ALTER TABLE "Aluno" ADD COLUMN     "bloqueadoAte" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "Reserva" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "aulaId" UUID NOT NULL,
    "alunoId" UUID NOT NULL,
    "status" "StatusReserva" NOT NULL,
    "canceladaEm" TIMESTAMP(3),
    "criadoEm" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Reserva_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Reserva_aulaId_status_criadoEm_idx" ON "Reserva"("aulaId", "status", "criadoEm");

-- CreateIndex
CREATE INDEX "Reserva_alunoId_status_idx" ON "Reserva"("alunoId", "status");

-- AddForeignKey
ALTER TABLE "Reserva" ADD CONSTRAINT "Reserva_aulaId_fkey" FOREIGN KEY ("aulaId") REFERENCES "Aula"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Reserva" ADD CONSTRAINT "Reserva_alunoId_fkey" FOREIGN KEY ("alunoId") REFERENCES "Aluno"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ===================================================================
-- Regra escrita à mão (o Prisma não sabe gerar)
-- ===================================================================

-- O MESMO ALUNO não pode ter duas reservas ATIVAS (confirmada ou na fila) na MESMA aula.
-- Reservas canceladas, presenças e faltas não contam: dá para reservar de novo depois de cancelar.
-- (É um "único parcial". Usamos EXCLUDE em vez de um índice único parcial porque o Prisma
--  não conhece índices parciais e tentaria apagá-lo na próxima migration.)
ALTER TABLE "Reserva" ADD CONSTRAINT "Reserva_uma_ativa_por_aluno_na_aula"
  EXCLUDE USING btree ("aulaId" WITH =, "alunoId" WITH =)
  WHERE ("status" IN ('CONFIRMADA', 'ESPERA'));
