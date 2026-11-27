/*
  Warnings:

  - The primary key for the `Unidade` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - The `id` column on the `Unidade` table would be dropped and recreated. This will lead to data loss if there is data in the column.

*/
-- AlterTable
ALTER TABLE "Unidade" DROP CONSTRAINT "Unidade_pkey",
DROP COLUMN "id",
ADD COLUMN     "id" UUID NOT NULL DEFAULT gen_random_uuid(),
ALTER COLUMN "atualizadoEm" SET DEFAULT CURRENT_TIMESTAMP,
ADD CONSTRAINT "Unidade_pkey" PRIMARY KEY ("id");
