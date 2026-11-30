-- CreateTable
CREATE TABLE "Instrutor" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "usuarioId" UUID NOT NULL,
    "nome" TEXT NOT NULL,
    "cpf" TEXT NOT NULL,
    "cref" TEXT NOT NULL,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Instrutor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "_InstrutorToModalidade" (
    "A" UUID NOT NULL,
    "B" UUID NOT NULL,

    CONSTRAINT "_InstrutorToModalidade_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateIndex
CREATE UNIQUE INDEX "Instrutor_usuarioId_key" ON "Instrutor"("usuarioId");

-- CreateIndex
CREATE UNIQUE INDEX "Instrutor_cpf_key" ON "Instrutor"("cpf");

-- CreateIndex
CREATE UNIQUE INDEX "Instrutor_cref_key" ON "Instrutor"("cref");

-- CreateIndex
CREATE INDEX "_InstrutorToModalidade_B_index" ON "_InstrutorToModalidade"("B");

-- AddForeignKey
ALTER TABLE "Instrutor" ADD CONSTRAINT "Instrutor_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_InstrutorToModalidade" ADD CONSTRAINT "_InstrutorToModalidade_A_fkey" FOREIGN KEY ("A") REFERENCES "Instrutor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_InstrutorToModalidade" ADD CONSTRAINT "_InstrutorToModalidade_B_fkey" FOREIGN KEY ("B") REFERENCES "Modalidade"("id") ON DELETE CASCADE ON UPDATE CASCADE;
